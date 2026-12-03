"""Schools (§2, §6.1): state schools near each area, weighted by inspection result and distance.

Reads table `areas` (with `centre` in metres) and two files: the schools register (Get Information About Schools) and the
Ofsted latest-inspections file. Writes:
  school_list   one row per open state-funded school: name, phase, easting, northing, quality (0 to 1) and which result it came from
  schools       oa_code, region_code, primary_score, secondary_score, schools_pct, schools_pct_region
The order in which results count, and how each becomes a quality, is in `metrics.yaml` (decision D6, draft weights D7).
"""
import config
import download
import scoring

CORE_AREAS = ["Inclusion", "Curriculum and teaching", "Achievement", "Attendance and behaviour",
              "Personal development and wellbeing", "Leadership and governance"]
LEGACY_AREAS = ["Latest OEIF quality of education", "Latest OEIF behaviour and attitudes", "Latest OEIF personal development",
                "Latest OEIF effectiveness of leadership and management"]
STATE = ("Local authority maintained schools", "Academies", "Free Schools")
PRIMARY = ("Primary", "Middle deemed primary", "All-through")
SECONDARY = ("Secondary", "Middle deemed secondary", "All-through")


def sql_text(value):
    return str(value).replace("'", "''")


def case(column, weights):
    """SQL turning a column's text values into numbers, null for any other value."""
    return "CASE " + " ".join(f"WHEN \"{column}\" = '{sql_text(k)}' THEN {float(v)}" for k, v in weights.items()) + " END"


def read_utf8(source, target):
    """The schools register is in Windows-1252, which DuckDB doesn't read: a UTF-8 copy is made next to the staged files."""
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_text(source.read_bytes().decode("cp1252", errors="replace"), encoding="utf-8", newline="")
    return target


def load_schools(con, gias_csv, ofsted_csv, weights):
    """Table `school_list`."""
    card, legacy, ungraded = weights["report_card"], weights["legacy"], weights["ungraded"]
    unknown = float(weights["unknown_quality"])
    core = " + ".join(f"coalesce({case(c, card)}, 0)" for c in CORE_AREAS)
    core_known = " + ".join(f"CAST({case(c, card)} IS NOT NULL AS INTEGER)" for c in CORE_AREAS)
    old = [case(c, legacy) for c in LEGACY_AREAS]
    old_sum = " + ".join(f"coalesce({e}, 0)" for e in old)
    old_known = " + ".join(f"CAST({e} IS NOT NULL AS INTEGER)" for e in old)
    con.execute(f"""
        CREATE OR REPLACE TEMP TABLE ofsted AS
        SELECT URN AS urn,
               CASE WHEN "Does the latest full inspection relate to the URN of the current school?" = 'Yes'
                         AND ({core_known}) > 0 THEN
                    CASE WHEN "Safeguarding standards" = 'Not met' THEN 0.0 ELSE ({core}) / ({core_known}) END END AS card,
               CASE WHEN "Does the latest OEIF graded inspection relate to the URN of the current school?" = 'Yes'
                    THEN {case("Latest OEIF overall effectiveness", legacy)} END AS overall,
               CASE WHEN "Does the latest OEIF graded inspection relate to the URN of the current school?" = 'Yes'
                         AND ({old_known}) > 0 THEN ({old_sum}) / ({old_known}) END AS areas,
               CASE WHEN "Does the ungraded inspection relate to the URN of the current school?" = 'Yes'
                    THEN {case("Ungraded inspection overall outcome", ungraded)} END AS named
        FROM read_csv('{sql_text(ofsted_csv)}', header = true, all_varchar = true)""")
    con.execute(f"""
        CREATE OR REPLACE TABLE school_list AS
        SELECT g.URN AS urn, g.EstablishmentName AS name, g."PhaseOfEducation (name)" AS phase,
               CAST(g.Easting AS DOUBLE) AS e, CAST(g.Northing AS DOUBLE) AS n,
               coalesce(o.card, o.overall, o.areas, o.named, {unknown}) AS quality,
               CASE WHEN o.card IS NOT NULL THEN 'report_card' WHEN o.overall IS NOT NULL THEN 'legacy_overall'
                    WHEN o.areas IS NOT NULL THEN 'legacy_areas' WHEN o.named IS NOT NULL THEN 'ungraded_named_grade'
                    ELSE 'distance_only' END AS basis
        FROM read_csv('{sql_text(gias_csv)}', header = true, all_varchar = true) g
        LEFT JOIN ofsted o ON o.urn = g.URN
        WHERE g."EstablishmentStatus (name)" IN ('Open', 'Open, but proposed to close')
          AND g."EstablishmentTypeGroup (name)" IN ({", ".join(repr(s) for s in STATE)})
          AND g."PhaseOfEducation (name)" IN ({", ".join(repr(s) for s in sorted({*PRIMARY, *SECONDARY}))})
          AND g.Easting IS NOT NULL AND g.Northing IS NOT NULL""")


def phase_scores(con, phases, radius, top_n):
    """Table `phase_<name>(oa_code, score)`: the mean of the area's best `top_n` contributions, where a school contributes
    its quality, fading in a straight line to nothing at `radius` metres from the area's centre. Fewer schools count as zero."""
    radius = float(radius)
    for name, places in phases:
        con.execute(f"""
            CREATE OR REPLACE TEMP TABLE phase_{name} AS
            SELECT oa_code, sum(c) / {int(top_n)} AS score
            FROM (
                SELECT oa_code, c, row_number() OVER (PARTITION BY oa_code ORDER BY c DESC) AS r
                FROM (
                    SELECT c.oa_code, s.quality * (1 - sqrt(pow(s.e - c.e, 2) + pow(s.n - c.n, 2)) / {radius}) AS c,
                           sqrt(pow(s.e - c.e, 2) + pow(s.n - c.n, 2)) AS d
                    FROM (SELECT oa_code, ST_X(centre) AS e, ST_Y(centre) AS n,
                                 CAST(floor(ST_X(centre) / {radius}) AS BIGINT) + dx AS gx,
                                 CAST(floor(ST_Y(centre) / {radius}) AS BIGINT) + dy AS gy
                          FROM areas, {scoring.NEIGHBOURS}) c
                    JOIN (SELECT quality, e, n, CAST(floor(e / {radius}) AS BIGINT) AS gx, CAST(floor(n / {radius}) AS BIGINT) AS gy
                          FROM school_list WHERE phase IN ({", ".join(repr(p) for p in places)})) s USING (gx, gy))
                WHERE d < {radius})
            WHERE r <= {int(top_n)}
            GROUP BY oa_code""")


def schools(con, gias_csv, ofsted_csv, method):
    """Tables `school_list` and `schools`."""
    load_schools(con, gias_csv, ofsted_csv, method["outcome_weights"])
    top = method["top_n"]
    phase_scores(con, [("primary", PRIMARY)], method["primary_radius_m"], top)
    phase_scores(con, [("secondary", SECONDARY)], method["secondary_radius_m"], top)
    weights = method["phase_weights"]
    total = weights["primary"] + weights["secondary"]
    con.execute(f"""
        CREATE OR REPLACE TABLE schools AS
        WITH measures AS (
            SELECT a.oa_code, a.region_code, coalesce(p.score, 0) AS primary_score, coalesce(s.score, 0) AS secondary_score,
                   ({weights["primary"]} * coalesce(p.score, 0) + {weights["secondary"]} * coalesce(s.score, 0)) / {total} AS score
            FROM areas a LEFT JOIN phase_primary p USING (oa_code) LEFT JOIN phase_secondary s USING (oa_code)
        )
        SELECT oa_code, region_code, round(primary_score, 3) AS primary_score, round(secondary_score, 3) AS secondary_score,
               {scoring.percentile_national("score")} AS schools_pct, {scoring.percentile_regional("score")} AS schools_pct_region
        FROM measures""")


def build_schools(con, sources, method):
    gias = read_utf8(download.target("gias", sources["gias"]), config.STAGE / "schools" / "gias_utf8.csv")
    schools(con, gias, download.target("ofsted_inspections", sources["ofsted_inspections"]), method)


def main():
    import build  # here, not at the top, to keep imports in one direction

    sources = config.load_yaml(config.SOURCES)
    con = build.connect()
    print("schools", flush=True)
    build_schools(con, sources, config.metrics()["metrics"]["schools"]["method"])
    print(con.execute("SELECT basis, count(*), round(avg(quality), 2) FROM school_list GROUP BY 1 ORDER BY 2 DESC").fetchall())
    print(con.execute("SELECT count(*) FROM school_list").fetchone(), con.execute(
        "SELECT round(avg(primary_score), 2), round(avg(secondary_score), 2), min(schools_pct), max(schools_pct) FROM schools").fetchone())
    con.close()


if __name__ == "__main__":
    main()

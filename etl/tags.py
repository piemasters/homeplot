"""Overall score, grade and area tags (§6.1, §6.3), worked out from the sub-scores already built.

Reads the tables of every built sub-score (`<id>_pct`), `flood`, `surface_water` and the census tables, and writes:
  area_tags  oa_code, overall_score (0 to 100, national), grade (A to E), tags (a list)
The overall score is the mean of the sub-scores' national percentiles weighted by their default weights; a sub-score an
area doesn't have is left out and the others count in proportion. Rules and weights are in `metrics.yaml`.
"""
import config

MEASURE_TABLES = {"flood_zone": ("flood", "flood_zone"), "surface_water_risk": ("surface_water", "surface_water_risk")}


def overall_sql(metrics, ids):
    """SQL for the overall score from the built sub-scores, or None if their weights add up to nothing."""
    weighted = [(m, float(metrics[m]["default_weight"])) for m in ids if float(metrics[m]["default_weight"]) > 0]
    if not weighted:
        return "NULL"
    top = " + ".join(f"coalesce({m}.{m}_pct * {w}, 0)" for m, w in weighted)
    bottom = " + ".join(f"CASE WHEN {m}.{m}_pct IS NULL THEN 0 ELSE {w} END" for m, w in weighted)
    return f"round(({top}) / nullif({bottom}, 0), 1)"


def grade_sql(score, grades):
    """SQL naming the grade for a score: the best grade whose lowest score is reached."""
    ordered = sorted(grades.items(), key=lambda item: -item[1])
    whens = " ".join(f"WHEN {score} >= {low} THEN '{name}'" for name, low in ordered)
    return f"CASE WHEN {score} IS NULL THEN NULL {whens} END"


def census_value(measure):
    """SQL for a census figure as a percentage, from table alias `c_<group>`."""
    return " + ".join(f"coalesce(c_{measure['group']}.{part}, 0)" for part in measure["parts"])


def condition_sql(condition, measures):
    """SQL that is true when an area meets one condition; null or false otherwise."""
    if "metric" in condition:
        return f"{condition['metric']}.{condition['metric']}_pct >= {float(condition['at_least'])}"
    if "measure" in condition:
        table, column = MEASURE_TABLES[condition["measure"]]
        return f"{table}.{column} >= {float(condition['at_least'])}"
    name = condition["census"]
    value = f"({census_value(measures[name])})"
    if "at_least" in condition:
        return f"{value} >= {float(condition['at_least']) * 100}"
    if condition.get("above") == "national_median":
        return f"{value} > (SELECT median({value}) FROM census_totals JOIN {_groups(measures[name])} USING (oa_code))"
    if "top_share" in condition:
        return f"{value} >= (SELECT quantile_cont({value}, {1 - float(condition['top_share'])}) FROM census_totals JOIN {_groups(measures[name])} USING (oa_code))"
    raise SystemExit(f"tag condition {condition} isn't understood")


def _groups(measure):
    group = measure["group"]
    return f"census_{group} c_{group}"


def build_tags(con, settings):
    """Table `area_tags`."""
    ids = config.built_metrics()
    metrics = settings["metrics"]
    measures = settings["tag_measures"]
    groups = sorted({m["group"] for m in measures.values()})
    joins = " ".join(f"LEFT JOIN {m} USING (oa_code)" for m in ids)
    joins += " LEFT JOIN flood USING (oa_code) LEFT JOIN surface_water USING (oa_code)"
    joins += "".join(f" LEFT JOIN census_{g} c_{g} USING (oa_code)" for g in groups)
    tests = []
    for tag, rule in settings["tags"].items():
        tests.append(f"CASE WHEN {' AND '.join(f'coalesce({condition_sql(c, measures)}, false)' for c in rule['all'])} "
                     f"THEN ['{tag}'] ELSE []::VARCHAR[] END")
    tag_list = " || ".join(tests) if tests else "[]::VARCHAR[]"
    con.execute(f"""
        CREATE OR REPLACE TABLE area_tags AS
        WITH scored AS (
            SELECT areas.oa_code, {overall_sql(metrics, ids)} AS overall_score, {tag_list} AS tags
            FROM areas {joins}
        )
        SELECT oa_code, overall_score, {grade_sql("overall_score", settings["overall"]["grades"])} AS grade, tags FROM scored""")


def main():
    import build  # here, not at the top, to keep imports in one direction

    con = build.connect()
    print("tags", flush=True)
    build_tags(con, config.metrics())
    print(con.execute("SELECT grade, count(*) FROM area_tags GROUP BY 1 ORDER BY 1").fetchall())
    print(con.execute("SELECT t, count(*) FROM (SELECT unnest(tags) AS t FROM area_tags) GROUP BY 1 ORDER BY 2 DESC").fetchall())
    con.close()


if __name__ == "__main__":
    main()

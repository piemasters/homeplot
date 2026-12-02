"""Census 2021 figures for each Output Area (§2, §5 `demographics`, §6.4).

Which table headings make up each figure is declared in `metrics.yaml` (`census`), never here. Writes tables:
  census_totals  oa_code, residents (the TS001 count)
  census_shares  oa_code, then for every group a base count and a percentage for each part
Ethnicity, religion and country of birth are never read (§6.4).
"""
import csv
import json

import config
import download

PROTECTED = ("ts021", "ts030", "ts012")  # ethnicity, religion, country of birth: never used (§6.4)


def clean(heading):
    """A table heading without its measure suffix and extra white space."""
    return " ".join(str(heading).split()).replace("; measures: Value", "")


def sql_text(value):
    return str(value).replace("'", "''")


def read_header(path):
    with open(path, newline="", encoding="utf-8-sig") as handle:
        return next(csv.reader(handle))


def column_numbers(table, header, wanted):
    """Column positions for headings. A heading that isn't in the file stops the run."""
    index = {clean(name): position for position, name in enumerate(header)}
    missing = [name for name in wanted if clean(name) not in index]
    if missing:
        raise SystemExit(f"{table}: no column headed {missing[0]!r}")
    return [index[clean(name)] for name in wanted]


def group_sql(table, header, group):
    """The SELECT list for one group: its base count and each part's count."""
    total = column_numbers(table, header, [group["total"]])[0]
    selects = [f"CAST(c{total} AS DOUBLE) AS base"]
    counted = []
    for name, headings in group["parts"].items():
        if headings == "rest":
            continue
        columns = column_numbers(table, header, headings)
        selects.append(f"({' + '.join(f'CAST(c{c} AS DOUBLE)' for c in columns)}) AS {name}")
        counted.append(name)
    for name, headings in group["parts"].items():
        if headings == "rest":  # whatever isn't in the other parts
            selects.append(f"(CAST(c{total} AS DOUBLE){''.join(f' - {c}' for c in counted)}) AS {name}")
    return selects


def read_table(con, table, path, selects):
    header = read_header(path)
    names = ", ".join(f"'c{i}'" for i in range(len(header)))
    con.execute(f"""
        CREATE OR REPLACE TEMP TABLE {table} AS
        SELECT c2 AS oa_code, {", ".join(selects)}
        FROM read_csv('{sql_text(path)}', header = true, names = [{names}], all_varchar = true)""")


def build_census(con, sources, settings):
    """Tables `census_totals` and one `census_<group>` per group in the settings."""
    used = [settings["residents"]["source"]] + [group["source"] for group in settings["groups"].values()]
    for source in used:
        if any(code in source.lower() for code in PROTECTED):
            raise SystemExit(f"{source}: protected characteristics must not be used (§6.4)")
    residents = settings["residents"]
    path = download.target(residents["source"], sources[residents["source"]])
    column = column_numbers(residents["source"], read_header(path), [residents["total"]])[0]
    read_table(con, "raw_residents", path, [f"CAST(c{column} AS INTEGER) AS residents"])
    con.execute("CREATE OR REPLACE TABLE census_totals AS SELECT * FROM raw_residents WHERE oa_code LIKE 'E%'")
    for name, group in settings["groups"].items():
        path = download.target(group["source"], sources[group["source"]])
        read_table(con, f"raw_{name}", path, group_sql(group["source"], read_header(path), group))
        percentages = ", ".join(f"round(100 * {part} / nullif(base, 0), 1) AS {part}" for part in group["parts"])
        con.execute(f"""
            CREATE OR REPLACE TABLE census_{name} AS
            SELECT oa_code, CAST(base AS INTEGER) AS base, {percentages}
            FROM raw_{name} WHERE oa_code LIKE 'E%'""")


def demographics(con, settings, districts):
    """`oa_metrics.demographics` (§5) as JSON text for each covered area: the residents, and for each group
    the number it is based on and the percentage in each part."""
    result = {}
    for code, residents in con.execute(f"""
            SELECT t.oa_code, t.residents FROM census_totals t JOIN areas a USING (oa_code)
            WHERE a.lad_code IN ({districts})""").fetchall():
        result[code] = {"residents": residents}
    for name, group in settings["groups"].items():
        parts = list(group["parts"])
        for row in con.execute(f"""
                SELECT g.oa_code, g.base, {", ".join(f"g.{part}" for part in parts)}
                FROM census_{name} g JOIN areas a USING (oa_code) WHERE a.lad_code IN ({districts})""").fetchall():
            result[row[0]][name] = {"n": row[1], "pct": dict(zip(parts, row[2:]))}
    return {code: json.dumps(value, separators=(",", ":")) for code, value in result.items()}


def main():
    import build  # here, not at the top, to keep imports in one direction

    sources = config.load_yaml(config.SOURCES)
    settings = config.metrics()["census"]
    con = build.connect()
    print("census", flush=True)
    build_census(con, sources, settings)
    residents, low, high = con.execute("SELECT sum(residents), min(residents), max(residents) FROM census_totals").fetchone()
    print(f"residents {residents:,} in {con.execute('SELECT count(*) FROM census_totals').fetchone()[0]:,} areas ({low} to {high} each)")
    for name, group in settings["groups"].items():
        parts = list(group["parts"])
        averages = con.execute(f"SELECT {', '.join(f'round(avg({p}), 1)' for p in parts)} FROM census_{name}").fetchone()
        print(f"  {name}: " + ", ".join(f"{p} {a}%" for p, a in zip(parts, averages)))
    con.close()


if __name__ == "__main__":
    main()

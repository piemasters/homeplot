"""UK House Price Index (§2, §5, §6.5): average prices and index values by area, month and type of home.

Source: the HM Land Registry full file. Writes table `hpi`, one row per area, month and type of home ('A' all, 'D', 'S',
'T', 'F'), from `since` for the covered districts, their regions and England. The latest months are marked provisional,
because they're revised as late registrations arrive. It isn't a sample, so the §6.1 small-numbers rules don't apply.
"""
import config
import download

# type letter: (average price column, index column, sales volume column or None)
COLUMNS = {
    "A": ("AveragePrice", "Index", "SalesVolume"),
    "D": ("DetachedPrice", "DetachedIndex", None),
    "S": ("SemiDetachedPrice", "SemiDetachedIndex", None),
    "T": ("TerracedPrice", "TerracedIndex", None),
    "F": ("FlatPrice", "FlatIndex", None),
}
ENGLAND = "E92000001"


def sql_text(value):
    return str(value).replace("'", "''")


def build_hpi(con, csv_path, area_codes, since, provisional_months):
    path = sql_text(csv_path)
    codes = ", ".join(f"'{sql_text(c)}'" for c in sorted(set(area_codes) | {ENGLAND}))
    parts = []
    for kind, (price, index, volume) in COLUMNS.items():
        sales = f"TRY_CAST(CAST(TRY_CAST(\"{volume}\" AS DOUBLE) AS BIGINT) AS INTEGER)" if volume else "CAST(NULL AS INTEGER)"
        parts.append(f"""
            SELECT AreaCode AS area_code, strptime(Date, '%d/%m/%Y')::DATE AS month, '{kind}' AS property_type,
                   TRY_CAST("{index}" AS REAL) AS index_value, TRY_CAST(CAST(TRY_CAST("{price}" AS DOUBLE) AS BIGINT) AS INTEGER) AS average_price,
                   {sales} AS sales_volume
            FROM read_csv('{path}', header = true, all_varchar = true) WHERE AreaCode IN ({codes})""")
    con.execute(f"""
        CREATE OR REPLACE TABLE hpi AS
        WITH long AS ({" UNION ALL ".join(parts)})
        SELECT area_code, month, property_type, index_value, average_price, sales_volume,
               month > (SELECT max(month) FROM long) - INTERVAL '{int(provisional_months)} months' AS provisional
        FROM long WHERE month >= DATE '{since}' AND index_value IS NOT NULL AND average_price IS NOT NULL""")


def main():
    import build

    sources = config.load_yaml(config.SOURCES)
    con = build.connect()
    districts = config.coverage()["districts"]
    regions = [r[0] for r in con.execute("SELECT DISTINCT region_code FROM areas WHERE list_contains(?, lad_code)", [list(districts)]).fetchall()]
    build_hpi(con, download.target("uk_hpi", sources["uk_hpi"]), [*districts, *regions], "2015-01-01",
              config.metrics()["home"]["hpi_provisional_months"])
    print(con.execute("SELECT count(*), count(DISTINCT area_code), min(month), max(month), count(*) FILTER (WHERE provisional) FROM hpi").fetchone())
    con.close()


if __name__ == "__main__":
    main()

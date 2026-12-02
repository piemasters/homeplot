"""House prices (§6.1): sales placed in their Output Area, and a median for each area and house type.

Reads table `areas(oa_code, lsoa_code, msoa_code)` in data/stage/etl.duckdb and writes:
  sales          every standard sale of a house type in the stored period, with its area and postcode point
  price_medians  one row per area and house type: the median, the number of sales behind it, and the
                 geography those sales came from ('oa', 'lsoa' or 'msoa'); null when even the MSOA is too small
"""
import config
import download

PPD_COLUMNS = ["id", "price", "date", "postcode", "type", "new", "tenure", "paon", "saon", "street", "locality", "town", "district",
               "county", "category", "status"]


def sql_text(value):
    return str(value).replace("'", "''")


def load_sales(con, files, postcodes_csv, stored_months):
    """Tables `postcodes`, `sales_all` and `sales`. Sales are standard ones (category A) of the four house types."""
    con.execute(f"""
        CREATE OR REPLACE TABLE postcodes AS
        SELECT pcds AS postcode, oa21cd AS oa_code, TRY_CAST(lat AS DOUBLE) AS lat, TRY_CAST("long" AS DOUBLE) AS lng
        FROM read_csv('{sql_text(postcodes_csv)}', header = true, all_varchar = true)""")
    names = ", ".join(f"'{name}'" for name in PPD_COLUMNS)
    con.execute(f"""
        CREATE OR REPLACE TABLE sales_all AS
        SELECT replace(replace(id, '{{', ''), '}}', '') AS transaction_id, CAST(price AS INTEGER) AS price,
               CAST(date AS DATE) AS transfer_date, postcode, type AS property_type, new = 'Y' AS new_build,
               tenure, paon, saon, street
        FROM read_csv('{sql_text(files)}', header = false, all_varchar = true, quote = '"', escape = '"', names = [{names}])
        WHERE category = 'A' AND status <> 'D' AND type IN ('D', 'S', 'T', 'F')""")
    # The stored period ends with the month of the latest sale. Sales in Wales have no English area and are left out.
    start = f"(SELECT date_trunc('month', max(transfer_date)) FROM sales_all) - INTERVAL '{int(stored_months) - 1} months'"
    con.execute(f"""
        CREATE OR REPLACE TABLE sales AS
        SELECT s.*, p.oa_code, p.lat, p.lng
        FROM sales_all s JOIN postcodes p USING (postcode)
        WHERE s.transfer_date >= {start} AND p.oa_code IN (SELECT oa_code FROM areas)""")
    # Sales whose postcode isn't in the directory at all (a new postcode, or a typing error): the share is checked by the gate.
    con.execute(f"""
        CREATE OR REPLACE TABLE sales_checks AS
        SELECT count(*) AS in_period, count(*) FILTER (WHERE p.postcode IS NULL) AS no_postcode
        FROM sales_all s LEFT JOIN (SELECT DISTINCT postcode FROM postcodes) p USING (postcode)
        WHERE s.transfer_date >= {start}""")


def medians(con, window_months, min_sales):
    """Table `price_medians`. An area's median uses its own sales if there are enough, otherwise its
    neighbourhood's (LSOA), otherwise its wider neighbourhood's (MSOA). The sales behind a median are always
    at least `min_sales`, in the last `window_months` months to the latest sale."""
    enough = int(min_sales)
    con.execute(f"""
        CREATE OR REPLACE TABLE price_medians AS
        WITH recent AS (
            SELECT s.property_type, s.price, a.oa_code, a.lsoa_code, a.msoa_code
            FROM sales s JOIN areas a USING (oa_code)
            WHERE s.transfer_date >= (SELECT date_trunc('month', max(transfer_date)) FROM sales) - INTERVAL '{int(window_months) - 1} months'
        ),
        by_oa AS (SELECT oa_code, property_type, count(*) AS n, median(price) AS m FROM recent GROUP BY ALL),
        by_lsoa AS (SELECT lsoa_code, property_type, count(*) AS n, median(price) AS m FROM recent GROUP BY ALL),
        by_msoa AS (SELECT msoa_code, property_type, count(*) AS n, median(price) AS m FROM recent GROUP BY ALL),
        grid AS (SELECT a.oa_code, a.lsoa_code, a.msoa_code, t.property_type
                 FROM areas a CROSS JOIN (VALUES ('D'), ('S'), ('T'), ('F')) t(property_type))
        SELECT g.oa_code, g.property_type,
               CASE WHEN o.n >= {enough} THEN 'oa' WHEN l.n >= {enough} THEN 'lsoa' WHEN m.n >= {enough} THEN 'msoa' END AS level,
               CAST(round(CASE WHEN o.n >= {enough} THEN o.m WHEN l.n >= {enough} THEN l.m WHEN m.n >= {enough} THEN m.m END)
                    AS INTEGER) AS median,
               CASE WHEN o.n >= {enough} THEN o.n WHEN l.n >= {enough} THEN l.n WHEN m.n >= {enough} THEN m.n END AS n
        FROM grid g
        LEFT JOIN by_oa o USING (oa_code, property_type)
        LEFT JOIN by_lsoa l ON l.lsoa_code = g.lsoa_code AND l.property_type = g.property_type
        LEFT JOIN by_msoa m ON m.msoa_code = g.msoa_code AND m.property_type = g.property_type""")


def build_prices(con, sources, settings):
    files = f"{download.target('price_paid', sources['price_paid'])}/pp-*.csv"
    load_sales(con, files, download.target("onspd", sources["onspd"]), settings["stored_months"])
    medians(con, settings["window_months"], settings["min_sales"])


def main():
    sources = config.load_yaml(config.SOURCES)
    settings = config.metrics()["prices"]
    import build  # here, not at the top: the build module imports this one

    con = build.connect()
    print("prices", flush=True)
    build_prices(con, sources, settings)
    total, kept, first, last = con.execute("""
        SELECT (SELECT count(*) FROM sales_all), count(*), min(transfer_date), max(transfer_date) FROM sales""").fetchone()
    period, unplaced = con.execute("SELECT in_period, no_postcode FROM sales_checks").fetchone()
    print(f"standard sales read {total:,}; {period:,} in the period, of which {unplaced:,} ({unplaced / period:.2%}) have a postcode "
          f"that isn't in the directory; kept {kept:,} in England, {first} to {last}")
    for kind, level, count, low, high in con.execute("""
            SELECT property_type, coalesce(level, 'none'), count(*), min(median), max(median)
            FROM price_medians GROUP BY ALL ORDER BY 1, 2""").fetchall():
        print(f"  {kind} medians from {level}: {count:,} areas" + (f", £{low:,} to £{high:,}" if low else ""))
    con.close()


if __name__ == "__main__":
    main()

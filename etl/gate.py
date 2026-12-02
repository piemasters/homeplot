"""The publish gate (§4): nothing goes live unless every check passes. Phase 2 adds more checks."""

TILE_MAX_BYTES = 200_000          # areas map file, §15.2
DATABASE_MAX_BYTES = 400_000_000  # Stage 0 budget, §11.4
SCORES = ("greenspace_pct", "greenspace_pct_region")
ROW_COUNT_TOLERANCE = 0.10        # each dataset's rows may change by this much between versions, §4
MAX_UNPLACED_SALES = 0.02         # sales whose postcode isn't in the postcode directory
HOUSE_TYPES = ("D", "S", "T", "F")


def check_scores(con, expected_england, districts):
    """Checks tables `areas` and `greenspace`. Returns a list of problems; empty means pass."""
    problems = []
    areas = con.execute("SELECT count(*) FROM areas").fetchone()[0]
    if areas != expected_england:
        problems.append(f"England has {areas} areas, expected {expected_england}")
    unscored = con.execute("SELECT count(*) FROM areas a LEFT JOIN greenspace g USING (oa_code) WHERE g.oa_code IS NULL").fetchone()[0]
    if unscored:
        problems.append(f"{unscored} areas have no score row")
    for column in SCORES:
        total, empty, low, high, distinct = con.execute(
            f"SELECT count(*), count(*) - count({column}), min({column}), max({column}), count(DISTINCT {column}) FROM greenspace"
        ).fetchone()
        if total == 0 or empty:
            problems.append(f"{column}: {empty} empty values out of {total}")
        elif distinct < 2:
            problems.append(f"{column}: every value is the same")
        elif low < 0 or high > 100:
            problems.append(f"{column}: values from {low} to {high} are outside 0 to 100")
    no_region = con.execute("SELECT count(*) FROM areas WHERE region_code IS NULL OR lad_code IS NULL").fetchone()[0]
    if no_region:
        problems.append(f"{no_region} areas have no district or region")
    found = {row[0] for row in con.execute("SELECT DISTINCT lad_code FROM areas").fetchall()}
    missing = sorted(set(districts) - found)
    if missing:
        problems.append(f"no areas for district(s) {', '.join(missing)}")
    return problems


def check_tiles(sizes):
    """`sizes` is a list of compressed tile sizes in bytes."""
    if not sizes:
        return ["the map file has no tiles"]
    largest = max(sizes)
    return [f"largest map tile is {largest} bytes, over {TILE_MAX_BYTES}"] if largest > TILE_MAX_BYTES else []


def check_database(size):
    return [f"database is {size} bytes, over the {DATABASE_MAX_BYTES} budget"] if size > DATABASE_MAX_BYTES else []


def check_counts(previous, current, tolerance=ROW_COUNT_TOLERANCE):
    """Row counts per dataset must stay within `tolerance` of the previous version's. No history means no check."""
    problems = []
    for name, count in current.items():
        before = previous.get(name)
        if before and abs(count - before) / before > tolerance:
            problems.append(f"{name} has {count} rows, {before} in the last version (more than {tolerance:.0%} different)")
    return problems


def check_prices(con, min_sales, levels):
    """Checks tables `areas`, `price_medians` and `sales_checks` (§4, §6.1). Returns a list of problems."""
    problems = []
    areas = con.execute("SELECT count(*) FROM areas").fetchone()[0]
    rows, kinds = con.execute("SELECT count(*), count(DISTINCT property_type) FROM price_medians").fetchone()
    if rows != areas * len(HOUSE_TYPES) or kinds != len(HOUSE_TYPES):
        problems.append(f"price medians have {rows} rows for {areas} areas and {kinds} house types")
    small = con.execute("SELECT count(*) FROM price_medians WHERE median IS NOT NULL AND n < ?", [min_sales]).fetchone()[0]
    if small:
        problems.append(f"{small} medians use fewer than {min_sales} sales")
    bad_level = con.execute(f"""SELECT count(*) FROM price_medians WHERE
        (median IS NULL) <> (level IS NULL) OR (median IS NULL) <> (n IS NULL) OR median <= 0
        OR level NOT IN ({", ".join(repr(x) for x in levels)})""").fetchone()[0]
    if bad_level:
        problems.append(f"{bad_level} medians have a missing or unknown geography, sample size or value")
    if con.execute("SELECT count(*) FROM price_medians WHERE median IS NOT NULL").fetchone()[0] == 0:
        problems.append("no area has a median price")
    in_period, unplaced = con.execute("SELECT in_period, no_postcode FROM sales_checks").fetchone()
    if not in_period or unplaced / in_period > MAX_UNPLACED_SALES:
        problems.append(f"{unplaced} of {in_period} sales have a postcode that isn't in the directory (limit {MAX_UNPLACED_SALES:.0%})")
    return problems

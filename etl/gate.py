"""The publish gate (§4): nothing goes live unless every check passes. Phase 2 adds more checks."""
import itertools

TILE_MAX_BYTES = 200_000          # areas map file, §15.2
TILE_AVERAGE_BYTES = 80_000       # and on average
DATABASE_MAX_BYTES = 400_000_000  # Stage 0 budget, §11.4
ROW_COUNT_TOLERANCE = 0.10        # each dataset's rows may change by this much between versions, §4
MAX_UNPLACED_SALES = 0.02         # sales whose postcode isn't in the postcode directory
HOUSE_TYPES = ("D", "S", "T", "F")
MAX_DROPPED_SHAPES = 0.005        # flood shapes with no area, which are left out (0.12% in October 2026)


def check_scores(con, expected_england, districts, metric_ids=("greenspace",), allowed_gaps=None):
    """Checks table `areas` and one table per sub-score named for it, with `<id>_pct` and `<id>_pct_region` (§4).
    Returns a list of problems; empty means pass. `allowed_gaps` maps a sub-score to the share of areas that may have none
    (where a data supplier is known to have gaps)."""
    problems = []
    allowed_gaps = allowed_gaps or {}
    areas = con.execute("SELECT count(*) FROM areas").fetchone()[0]
    if areas != expected_england:
        problems.append(f"England has {areas} areas, expected {expected_england}")
    for metric in metric_ids:
        unscored = con.execute(f"SELECT count(*) FROM areas a LEFT JOIN {metric} g USING (oa_code) WHERE g.oa_code IS NULL").fetchone()[0]
        if unscored:
            problems.append(f"{metric}: {unscored} areas have no score row")
        for column in (f"{metric}_pct", f"{metric}_pct_region"):
            total, empty, low, high, distinct = con.execute(
                f"SELECT count(*), count(*) - count({column}), min({column}), max({column}), count(DISTINCT {column}) FROM {metric}"
            ).fetchone()
            if total == 0 or (empty and empty / total > allowed_gaps.get(metric, 0)):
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


def check_crime(con, districts, months, min_forces, trend_min_count=None):
    """Checks tables `crime_window`, `crime_coverage`, `crime_points` and `safety` (§4): a full window of months, nearly all
    the forces in the latest month, and every covered district scored."""
    problems = []
    first, last, wanted = con.execute("SELECT first_month, last_month, months FROM crime_window").fetchone()
    have = con.execute("SELECT count(DISTINCT month) FROM crime_coverage WHERE month BETWEEN ? AND ?", [first, last]).fetchone()[0]
    if have != months or wanted != months:
        problems.append(f"crime: {have} months of data from {first} to {last}, expected {months}")
    forces = con.execute("SELECT count(DISTINCT force) FROM crime_coverage WHERE month = ?", [last]).fetchone()[0]
    if forces < min_forces:
        problems.append(f"crime: only {forces} forces supplied {last}, expected at least {min_forces}")
    unscored = con.execute(f"""SELECT count(*) FROM safety s JOIN areas a USING (oa_code)
                               WHERE s.safety_pct IS NULL AND a.lad_code IN ({", ".join(repr(d) for d in districts)})""").fetchone()[0]
    if unscored:
        problems.append(f"crime: {unscored} areas in the covered districts have no safety score")
    small = con.execute("SELECT count(*) FROM safety WHERE level = 'msoa' AND crimes < 1").fetchone()[0]
    if small:
        problems.append(f"crime: {small} rates rest on no crimes")
    if trend_min_count is not None:  # the small-numbers rule for the trend: both periods need enough crimes (§6.5)
        thin = con.execute("SELECT count(*) FROM crime_trend WHERE level IS NOT NULL AND (crimes_recent < ? OR crimes_before < ?)",
                           [trend_min_count, trend_min_count]).fetchone()[0]
        if thin:
            problems.append(f"crime: {thin} trends rest on fewer than {trend_min_count} crimes in a period")
        bare = con.execute("SELECT count(*) FROM crime_trend WHERE level IS NOT NULL AND (monthly IS NULL OR types IS NULL)").fetchone()[0]
        if bare:
            problems.append(f"crime: {bare} trends have no monthly counts or no types")
        areas, shown = con.execute("SELECT count(*), count(*) FILTER (WHERE level IS NOT NULL) FROM crime_trend").fetchone()
        if not areas or shown / areas < 0.5:
            problems.append(f"crime: only {shown} of {areas} areas have a trend")
    return problems


def check_schools(con, min_schools, max_distance_only_share):
    """Checks table `school_list` (§4): enough open state schools were read, and not too many have no inspection result."""
    problems = []
    total, bare = con.execute("SELECT count(*), count(*) FILTER (WHERE basis = 'distance_only') FROM school_list").fetchone()
    if total < min_schools:
        problems.append(f"schools: {total} schools read, expected at least {min_schools}")
    elif bare / total > max_distance_only_share:
        problems.append(f"schools: {bare} of {total} have no inspection result (limit {max_distance_only_share:.0%})")
    return problems


def check_amenities(con, min_places, categories):
    """Checks table `places` (§4): enough places were read, and every category has some."""
    problems = []
    total = con.execute("SELECT count(*) FROM places").fetchone()[0]
    if total < min_places:
        problems.append(f"amenities: {total} places read, expected at least {min_places}")
    have = {row[0] for row in con.execute("SELECT DISTINCT category FROM places").fetchall()}
    for missing in sorted(set(categories) - have):
        problems.append(f"amenities: no places found for {missing}")
    return problems


def check_tags(con, districts, tag_ids, grades):
    """Checks table `area_tags` (§4): every covered area has a score and a grade, every grade and tag is used somewhere, and
    no tag is on every area."""
    problems = []
    covered = ", ".join(repr(d) for d in districts)
    total, empty = con.execute(f"""SELECT count(*), count(*) FILTER (WHERE t.overall_score IS NULL OR t.grade IS NULL)
                                   FROM area_tags t JOIN areas a USING (oa_code) WHERE a.lad_code IN ({covered})""").fetchone()
    if total == 0 or empty:
        problems.append(f"tags: {empty} of {total} covered areas have no overall score or grade")
    used = {row[0] for row in con.execute("SELECT DISTINCT grade FROM area_tags").fetchall()}
    for grade in sorted(set(grades) - used):
        problems.append(f"tags: no area has grade {grade}")
    for tag in tag_ids:
        count = con.execute(f"SELECT count(*) FROM area_tags t JOIN areas a USING (oa_code) WHERE a.lad_code IN ({covered}) AND list_contains(t.tags, ?)", [tag]).fetchone()[0]
        if count == 0:
            problems.append(f"tags: no covered area has the tag {tag}")
        elif count == total:
            problems.append(f"tags: every covered area has the tag {tag}")
    return problems


def check_plots(con, sizes, councils, tile_max_bytes=500_000):
    """Checks tables `plots` and `plot_checks` and the sizes of the plot map file's tiles (§4, §15): every council has plots,
    each plot has an area and a unique ID, and no tile is over the limit."""
    problems = []
    found = {row[0]: row[1] for row in con.execute("SELECT council, plots FROM plot_checks").fetchall()}
    if len(found) < councils:
        problems.append(f"plots: {len(found)} councils' files read, expected {councils}")
    for council, count in sorted(found.items()):
        if count < 1000:
            problems.append(f"plots: only {count} plots read for {council}")
    total, unique, bad = con.execute("SELECT count(*), count(DISTINCT inspire_id), count(*) FILTER (WHERE area_m2 < 1) FROM plots").fetchone()
    if total == 0 or total != unique:
        problems.append(f"plots: {total} plots with {unique} different IDs")
    if bad:
        problems.append(f"plots: {bad} plots have no area")
    if not sizes:
        problems.append("plots: the map file has no tiles")
    elif max(sizes) > tile_max_bytes:
        problems.append(f"plots: largest tile is {max(sizes)} bytes, over {tile_max_bytes}")
    return problems


def check_tiles(sizes):
    """`sizes` is a list of compressed tile sizes in bytes."""
    if not sizes:
        return ["the map file has no tiles"]
    problems = []
    if max(sizes) > TILE_MAX_BYTES:
        problems.append(f"largest map tile is {max(sizes)} bytes, over {TILE_MAX_BYTES}")
    if sum(sizes) / len(sizes) > TILE_AVERAGE_BYTES:
        problems.append(f"average map tile is {sum(sizes) // len(sizes)} bytes, over {TILE_AVERAGE_BYTES}")
    return problems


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


PERCENT_ROUNDING = 0.1 * 10  # a group of up to ten parts, each rounded to a tenth of a percent


def check_census(con, settings):
    """Checks tables `areas`, `census_totals` and one `census_<group>` per group (§4). Returns a list of problems."""
    problems = []
    areas = con.execute("SELECT count(*) FROM areas").fetchone()[0]
    rows, empty = con.execute("SELECT count(*), count(*) FILTER (WHERE residents IS NULL OR residents <= 0) FROM census_totals").fetchone()
    if rows != areas or empty:
        problems.append(f"census residents: {rows} rows for {areas} areas, {empty} with no residents")
    if con.execute("SELECT count(*) FROM areas a LEFT JOIN census_totals t USING (oa_code) WHERE t.oa_code IS NULL").fetchone()[0]:
        problems.append("some areas have no census residents row")
    for name, group in settings["groups"].items():
        parts = list(group["parts"])
        rows, empty = con.execute(f"SELECT count(*), count(*) FILTER (WHERE base IS NULL OR base <= 0) FROM census_{name}").fetchone()
        if rows != areas:
            problems.append(f"census {name}: {rows} rows for {areas} areas")
        if empty:
            problems.append(f"census {name}: {empty} areas have nobody to count")
        outside = con.execute(f"""SELECT count(*) FROM census_{name}
            WHERE {" OR ".join(f"{p} < -0.05 OR {p} > 100.05" for p in parts)}""").fetchone()[0]
        if outside:
            problems.append(f"census {name}: {outside} areas have a part outside 0 to 100%")
        off = con.execute(f"""SELECT count(*) FROM census_{name}
            WHERE base > 0 AND abs(({" + ".join(parts)}) - 100) > {PERCENT_ROUNDING}""").fetchone()[0]
        if off:
            problems.append(f"census {name}: {off} areas whose parts don't add up to 100%")
    return problems


def check_flood(con, districts, bbox):
    """Checks tables `areas`, `flood_features` and `flood` (§4). `bbox` is the box the zones were asked for."""
    problems = []
    covered = con.execute("SELECT count(*) FROM areas WHERE list_contains(?, lad_code)", [list(districts)]).fetchone()[0]
    rows, bad = con.execute("SELECT count(*), count(*) FILTER (WHERE flood_zone IS NULL OR flood_zone NOT IN (1, 2, 3)) FROM flood").fetchone()
    if rows != covered or bad:
        problems.append(f"flood zones: {rows} rows for {covered} covered areas, {bad} without a zone 1, 2 or 3")
    read = con.execute("SELECT shapes_read FROM flood_checks").fetchone()[0]
    kept = con.execute("SELECT count(*) FROM flood_features").fetchone()[0]
    if read == 0 or (read - kept) / read > MAX_DROPPED_SHAPES:
        problems.append(f"{read - kept} of {read} flood shapes couldn't be used (limit {MAX_DROPPED_SHAPES:.1%})")
    kinds = dict(con.execute("SELECT zone, count(*) FROM flood_features GROUP BY 1").fetchall())
    for zone in ("FZ2", "FZ3"):
        if not kinds.get(zone):
            problems.append(f"no {zone} flood shapes were loaded")
    zones = {row[0] for row in con.execute("SELECT DISTINCT flood_zone FROM flood WHERE flood_zone IS NOT NULL").fetchall()}
    if not {1, 2, 3} <= zones:
        problems.append(f"covered areas fall in flood zones {sorted(zones)}, expected all of 1, 2 and 3")
    west, south, east, north = con.execute(
        "SELECT min(ST_XMin(geom)), min(ST_YMin(geom)), max(ST_XMax(geom)), max(ST_YMax(geom)) FROM areas WHERE list_contains(?, lad_code)",
        [list(districts)]).fetchone()
    if west < bbox[0] or south < bbox[1] or east > bbox[2] or north > bbox[3]:
        problems.append("the districts reach outside the box the flood zones were asked for")
    return problems


def check_surface_water(con, districts, bands):
    """Checks tables `areas`, `sw_features`, `sw_checks` and `surface_water` (§4). `bands` maps band names to levels."""
    problems = []
    covered = con.execute("SELECT count(*) FROM areas WHERE list_contains(?, lad_code)", [list(districts)]).fetchone()[0]
    rows, bad = con.execute("""SELECT count(*), count(*) FILTER (WHERE surface_water_risk IS NULL OR surface_water_risk NOT IN (0, 1, 2, 3))
                               FROM surface_water""").fetchone()
    if rows != covered or bad:
        problems.append(f"surface water: {rows} rows for {covered} covered areas, {bad} without a risk from 0 to 3")
    found = {row[0] for row in con.execute("SELECT DISTINCT band FROM sw_features").fetchall()}
    for band in bands:
        if band not in found:
            problems.append(f"no {band} surface water shapes were loaded")
    read = con.execute("SELECT shapes_read FROM sw_checks").fetchone()[0]
    kept = con.execute("SELECT count(*) FROM sw_features").fetchone()[0]
    if read == 0 or (read - kept) / read > MAX_DROPPED_SHAPES:
        problems.append(f"{read - kept} of {read} surface water shapes couldn't be used (limit {MAX_DROPPED_SHAPES:.1%})")
    levels = {row[0] for row in con.execute("SELECT DISTINCT surface_water_risk FROM surface_water WHERE surface_water_risk IS NOT NULL").fetchall()}
    if not {0, 3} <= levels:
        problems.append(f"covered areas have surface water risks {sorted(levels)}, expected at least 0 and 3")
    return problems


def check_tile_prices(con, names, keys, min_sales):
    """Checks the price columns of tables `tile_oa`, `tile_lsoa` and `tile_msoa` (§6.1): no median may rest on fewer than
    `min_sales` sales, and a median, its sales and its geography are all there or all absent. `names(key)` gives the three
    column names of a choice of house types."""
    problems = []
    for level in ("oa", "lsoa", "msoa"):
        for key in keys:
            median, sales, geography = names(key)
            few, mixed = con.execute(f"""
                SELECT count(*) FILTER (WHERE {median} IS NOT NULL AND {sales} < {int(min_sales)}),
                       count(*) FILTER (WHERE ({median} IS NULL) <> ({sales} IS NULL) OR ({median} IS NULL) <> ({geography} IS NULL))
                FROM tile_{level}""").fetchone()
            if few:
                problems.append(f"{level} {key}: {few} medians use fewer than {min_sales} sales")
            if mixed:
                problems.append(f"{level} {key}: {mixed} areas have a median, its sales and its geography only in part")
    return problems


def check_tile_figures(con, properties, score_ids, allowed_gaps):
    """Checks the match figures of tables `tile_oa`, `tile_lsoa` and `tile_msoa` (§6.2): every property the app reads is a column,
    each area has its centre and name, every score is within 0 to 100, and no score is missing for more areas than the known gaps allow.
    `properties` maps the app's property names to their short names in the map file."""
    problems = []
    for level in ("oa", "lsoa", "msoa"):
        columns = {row[0] for row in con.execute(f"DESCRIBE tile_{level}").fetchall()}
        for wanted in ("lat", "lng", "name", "nearest_station_m", "in_conservation_area", "flood_zone", "surface_water_risk"):
            if properties[wanted] not in columns:
                problems.append(f"{level}: no {properties[wanted]} property in the map file")
        for metric in score_ids:
            for column in (properties[metric], properties[f"{metric}_region"]):
                if column not in columns:
                    problems.append(f"{level}: no {column} property in the map file")
        if level != "oa":
            for wanted in ("flood_zone_best", "surface_water_risk_best", "nearest_station_best_m", "in_conservation_area_best"):
                if properties[wanted] not in columns:
                    problems.append(f"{level}: no {properties[wanted]} property in the map file")
        if problems:
            continue
        if level == "oa":
            streets = con.execute(f"SELECT count(*) FILTER (WHERE {properties['street']} IS NULL) / count(*) FROM tile_oa").fetchone()[0]
            if streets > 0.05:
                problems.append(f"oa: {streets:.0%} of areas have no street name (limit 5%)")
        total, no_centre, no_name = con.execute(f"""
            SELECT count(*), count(*) FILTER (WHERE {properties['lat']} IS NULL OR {properties['lng']} IS NULL),
                   count(*) FILTER (WHERE {properties['name']} IS NULL OR {properties['name']} = '') FROM tile_{level}""").fetchone()
        if no_centre or no_name:
            problems.append(f"{level}: {no_centre} areas have no centre and {no_name} no name")
        for metric in score_ids:
            for column in (properties[metric], properties[f"{metric}_region"]):
                empty, low, high = con.execute(f"SELECT count(*) - count({column}), min({column}), max({column}) FROM tile_{level}").fetchone()
                if empty and empty / total > allowed_gaps.get(metric, 0):
                    problems.append(f"{level} {column}: {empty} of {total} areas have no value")
                if low is not None and (low < 0 or high > 100):
                    problems.append(f"{level} {column}: values from {low} to {high} are outside 0 to 100")
    return problems


def check_price_bands(bands, keys):
    """Shading bands (§4): one set for every choice of house types, five edges each, starting at 0 and rising."""
    problems = [f"no price bands for {key}" for key in keys if key not in bands]
    for key, edges in bands.items():
        if len(edges) != 5 or edges[0] != 0 or any(b <= a for a, b in itertools.pairwise(edges)):
            problems.append(f"price bands for {key} are {edges}: expected five rising edges starting at 0")
    return problems


def check_conservation(con, districts):
    """Checks tables `areas`, `conservation_features`, `conservation_checks` and `conservation` (§4)."""
    problems = []
    covered = con.execute("SELECT count(*) FROM areas WHERE list_contains(?, lad_code)", [list(districts)]).fetchone()[0]
    rows, bad = con.execute("SELECT count(*), count(*) FILTER (WHERE in_conservation_area IS NULL) FROM conservation").fetchone()
    if rows != covered or bad:
        problems.append(f"conservation areas: {rows} rows for {covered} covered areas, {bad} without an answer")
    read = con.execute("SELECT shapes_read FROM conservation_checks").fetchone()[0]
    kept = con.execute("SELECT count(*) FROM conservation_features").fetchone()[0]
    if read == 0 or (read - kept) / read > MAX_DROPPED_SHAPES:
        problems.append(f"{read - kept} of {read} conservation area shapes couldn't be used (limit {MAX_DROPPED_SHAPES:.1%})")
    answers = {row[0] for row in con.execute("SELECT DISTINCT in_conservation_area FROM conservation").fetchall()}
    if answers != {True, False}:
        problems.append("covered areas should include some inside and some outside conservation areas")
    return problems


def check_hpi(con, districts, provisional_months):
    """Checks table `hpi` (§4): every covered district has the latest month for all types of home, and the provisional
    months are exactly the latest ones."""
    problems = []
    latest = con.execute("SELECT max(month) FROM hpi").fetchone()[0]
    if latest is None:
        return ["the price index is empty"]
    have = {row[0] for row in con.execute("SELECT area_code FROM hpi WHERE month = ? AND property_type = 'A'", [latest]).fetchall()}
    missing = sorted(set(districts) - have)
    if missing:
        problems.append(f"the price index has no {latest} figure for {', '.join(missing)}")
    kinds = {row[0] for row in con.execute("SELECT DISTINCT property_type FROM hpi").fetchall()}
    if kinds != {"A", "D", "S", "T", "F"}:
        problems.append(f"the price index has types {sorted(kinds)}, expected A, D, S, T and F")
    wrong = con.execute(f"""SELECT count(*) FROM hpi WHERE provisional <> (month > ? - INTERVAL '{int(provisional_months)} months')""", [latest]).fetchone()[0]
    if wrong:
        problems.append(f"{wrong} price index rows are marked provisional wrongly")
    return problems


def _in_band(problems, place, label, value, band):
    if value is None:
        problems.append(f"{place}: no {label}")
    elif not band[0] <= value <= band[1]:
        problems.append(f"{place}: {label} is {value}, expected {band[0]} to {band[1]}")


def check_spot_checks(con, spots):
    """Known places must land in their expected bands. Needs tables `postcodes`, `greenspace`, `price_medians`, `flood` and `surface_water`."""
    problems = []
    for spot in spots:
        place = spot["place"]
        row = con.execute("SELECT oa_code FROM postcodes WHERE postcode = ?", [spot["postcode"]]).fetchone()
        if row is None:
            problems.append(f"{place}: postcode {spot['postcode']} isn't in the directory")
            continue
        area = row[0]
        if "greenspace_pct" in spot:
            found = con.execute("SELECT greenspace_pct FROM greenspace WHERE oa_code = ?", [area]).fetchone()
            _in_band(problems, place, "green space score", found and found[0], spot["greenspace_pct"])
        for kind, band in spot.get("prices", {}).items():
            found = con.execute("SELECT median FROM price_medians WHERE oa_code = ? AND property_type = ?", [area, kind]).fetchone()
            _in_band(problems, place, f"median price for type {kind}", found and found[0], band)
        if "surface_water_risk" in spot:
            found = con.execute("SELECT surface_water_risk FROM surface_water WHERE oa_code = ?", [area]).fetchone()
            _in_band(problems, place, "surface water risk", found and found[0], spot["surface_water_risk"])
        if "flood_zone" in spot:
            found = con.execute("SELECT flood_zone FROM flood WHERE oa_code = ?", [area]).fetchone()
            _in_band(problems, place, "flood zone", found and found[0], spot["flood_zone"])
    return problems

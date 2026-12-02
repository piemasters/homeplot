"""Runs the pipeline. Without --publish nothing outside this computer changes.

    uv run python download.py
    uv run python run.py            # build, score, tile and check
    uv run python run.py --rehearse # also try the database load, then roll it back
    uv run python run.py --publish  # also load the database and publish the map file
"""
import sys

import build
import build_tiles
import config
import gate
import publish


def fail(problems):
    if problems:
        sys.exit("publish gate failed:\n  " + "\n  ".join(problems))


def main(argv):
    if "--skip-build" not in argv:
        build.main()
    con = build.connect()
    cover = config.coverage()
    fail(gate.check_scores(con, cover["england_output_areas"], cover["districts"]))
    print("score checks passed", flush=True)
    settings = config.metrics()["prices"]
    fail(gate.check_prices(con, settings["min_sales"], settings["levels"]))
    print("price checks passed", flush=True)
    fail(gate.check_census(con, config.metrics()["census"]))
    print("census checks passed", flush=True)
    fail(gate.check_flood(con, cover["districts"], cover["bbox"]))
    print("flood checks passed", flush=True)
    fail(gate.check_surface_water(con, cover["districts"], config.metrics()["measures"]["surface_water_risk"]["bands"]))
    print("surface water checks passed", flush=True)
    fail(gate.check_spot_checks(con, config.load_yaml(config.ETL / "spot_checks.yaml")))
    print("spot checks passed", flush=True)
    built = build_tiles.build(con)
    sizes = build_tiles.tile_sizes(built["mbtiles"])
    for zoom in range(build_tiles.MIN_ZOOM, build_tiles.MAX_ZOOM + 1):
        at = [size for size, z in sizes if z == zoom]
        print(f"zoom {zoom}: {len(at)} tiles, largest {max(at) / 1000:.0f} KB")
    problems = gate.check_tiles([size for size, _ in sizes])
    expected = con.execute(f"""SELECT count(*) FROM areas
        WHERE lad_code IN ({build_tiles.quoted(cover["districts"])})""").fetchone()[0]
    for zoom in (build_tiles.MIN_ZOOM, build_tiles.MAX_ZOOM):
        found = len(build_tiles.codes_in_tiles(built["mbtiles"], zoom))
        if found != expected:
            problems.append(f"zoom {zoom} holds {found} of {expected} areas")
    fail(problems)
    print(f"map checks passed: {expected} areas, {built['pmtiles'].stat().st_size / 1e6:.1f} MB")
    if "--rehearse" in argv:
        publish.load(con, config.load_yaml(config.SOURCES), keep=False)
    if "--publish" in argv:
        publish.publish(con, built)


if __name__ == "__main__":
    main(sys.argv[1:])

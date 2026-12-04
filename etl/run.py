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
import plots
import prices
import publish


def fail(problems):
    if problems:
        sys.exit("publish gate failed:\n  " + "\n  ".join(problems))


def main(argv):
    if "--skip-build" not in argv:
        build.main()
    con = build.connect()
    cover = config.coverage()
    fail(gate.check_scores(con, cover["england_output_areas"], cover["districts"], config.built_metrics(), config.allowed_gaps()))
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
    settings_schools = config.metrics()["metrics"]["schools"]["method"]
    crime_settings = config.metrics()["crime"]
    fail(gate.check_crime(con, cover["districts"], crime_settings["window_months"], crime_settings["min_forces"],
                          config.metrics()["home"]["crime_trend"]["min_count"]))
    print("crime checks passed", flush=True)
    fail(gate.check_schools(con, settings_schools["min_schools"], settings_schools["max_distance_only_share"]))
    print("school checks passed", flush=True)
    fail(gate.check_amenities(con, config.metrics()["metrics"]["amenities"]["method"]["min_places"], config.metrics()["metrics"]["amenities"]["method"]["categories"]))
    print("amenity checks passed", flush=True)
    fail(gate.check_tags(con, cover["districts"], config.metrics()["tags"], config.metrics()["overall"]["grades"]))
    print("tag checks passed", flush=True)
    fail(gate.check_conservation(con, cover["districts"]))
    fail(gate.check_hpi(con, cover["districts"], config.metrics()["home"]["hpi_provisional_months"]))
    print("conservation and price index checks passed", flush=True)
    fail(gate.check_spot_checks(con, config.load_yaml(config.ETL / "spot_checks.yaml")))
    print("spot checks passed", flush=True)
    built = build_tiles.build(con)
    sources = config.load_yaml(config.SOURCES)
    if "inspire" in sources and (config.STAGE.parent / "raw" / "inspire").exists():
        built["plots"] = plots.build_plots(con, sources)
        plot_sizes = [size for size, _ in build_tiles.tile_sizes(built["plots"]["mbtiles"])]
        fail(gate.check_plots(con, plot_sizes, sources["inspire"]["expected_files"]))
        print(f"plot checks passed: {built['plots']['count']:,} plots, {built['plots']['pmtiles'].stat().st_size / 1e6:.1f} MB, "
              f"largest tile {max(plot_sizes) / 1000:.0f} KB", flush=True)
    sizes = build_tiles.tile_sizes(built["mbtiles"])
    problems = gate.check_tiles([size for size, _ in sizes])
    for layer in build_tiles.settings()["layers"]:
        for zoom in range(layer["min_zoom"], layer["max_zoom"] + 1):
            at = [size for size, z in sizes if z == zoom]
            found = len(build_tiles.codes_in_tiles(built["mbtiles"], zoom, layer["id"]))
            print(f"{layer['id']} zoom {zoom}: {len(at)} tiles, largest {max(at) / 1000:.0f} KB, {found} areas", flush=True)
            if found != built["counts"][layer["id"]]:
                problems.append(f"{layer['id']} at zoom {zoom} holds {found} of {built['counts'][layer['id']]} areas")
    settings_prices = config.metrics()["prices"]
    problems += gate.check_tile_prices(con, build_tiles.price_names, prices.subsets(), settings_prices["min_sales"])
    problems += gate.check_tile_figures(con, build_tiles.settings()["properties"], config.built_metrics(), config.allowed_gaps())
    problems += gate.check_price_bands(built["price_bands"], prices.subsets())
    fail(problems)
    print(f"map checks passed: {built['counts']}, {built['pmtiles'].stat().st_size / 1e6:.1f} MB, "
          f"average tile {sum(size for size, _ in sizes) / len(sizes) / 1000:.0f} KB")
    if "--rehearse" in argv:
        publish.load(con, config.load_yaml(config.SOURCES), keep=False)
    if "--publish" in argv:
        publish.publish(con, built)


if __name__ == "__main__":
    main(sys.argv[1:])

"""Paths, settings files and environment values. Secrets are read, never printed."""
import os
import pathlib

import yaml

ROOT = pathlib.Path(__file__).resolve().parents[1]
ETL = ROOT / "etl"
RAW = ROOT / "data" / "raw"
STAGE = ROOT / "data" / "stage"
SOURCES = ETL / "sources.yaml"


def load_yaml(path):
    return yaml.safe_load(pathlib.Path(path).read_text())


def metrics():
    return load_yaml(ROOT / "packages" / "shared" / "metrics.yaml")


def built_metrics():
    """The sub-scores whose data and method are in place, in the order of metrics.yaml."""
    return [name for name, metric in metrics()["metrics"].items() if metric.get("built")]


def coverage():
    return load_yaml(ETL / "coverage.yaml")


def env(name):
    """A value from the environment, or from the git-ignored .env.local."""
    if name in os.environ:
        return os.environ[name]
    local = ROOT / ".env.local"
    if local.exists():
        for line in local.read_text().splitlines():
            key, sep, value = line.strip().partition("=")
            if sep and key == name:
                return value.strip().strip("\"'")
    raise SystemExit(f"{name} is not set (see .env.local.example)")


def allowed_gaps():
    """Sub-scores that may be missing for a known share of areas (a supplier's gap): {id: share}."""
    return {mid: m["method"]["max_unscored_share"] for mid, m in metrics()["metrics"].items() if "max_unscored_share" in m.get("method", {})}

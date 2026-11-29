"""Publish versioned, independently loadable research artifacts."""

import argparse
from collections import Counter, defaultdict
from hashlib import sha256
import json
import os
from pathlib import Path
import re
from tempfile import NamedTemporaryFile, TemporaryDirectory

from collector.session_lock import session_lock
from research.finance.features import derive, index_features
from research.finance.forecast import EVALUATION_MIN, TRAIN_MIN, evaluate, walk_forward
from research.finance.groups import SECTOR_COVERAGE, basket, exchange_comparison, observed_quality
from research.data.source import BENCHMARK, load_source, snapshot_digest
from research.finance.statistics import association_set, zero_flow_sensitivity


ROOT = Path(__file__).resolve().parents[1]
SCHEMA_VERSION = 1
METHOD_VERSION = "2026-11-research-v1"
GROUP_FORECAST_VERSION = 1
UNITS = {"return": "decimal", "volatility20": "decimal", "momentum20": "decimal",
         "net": "VND", "net_ols_predictor": "billion VND", "intensity": "decimal",
         "value": "VND", "volume": "shares", "net_volume": "shares",
         "close": "VND", "forecast_errors": "decimal"}


def json_text(value):
    return json.dumps(value, ensure_ascii=False, allow_nan=False, separators=(",", ":"))


def write_json(path, value):
    path.write_text(json_text(value), encoding="utf-8")


def read_json(path):
    return json.loads(path.read_text(encoding="utf-8"))


def digest(value):
    return sha256(json_text(value).encode("utf-8")).hexdigest()


def _first_change(old, new):
    return min((date for date in old.keys() | new.keys() if old.get(date) != new.get(date)), default=None)


def _filename(value):
    return digest(value)[:24] + ".json"


def _previous(output):
    try:
        manifest = read_json(output / "manifest.json")
        generation = manifest["generation"]
        if (manifest["schema_version"] == SCHEMA_VERSION and manifest["method_version"] == METHOD_VERSION
                and re.fullmatch(r"[a-zA-Z0-9_-]+", generation) and (output / generation).is_dir()):
            return manifest, output / generation
    except (OSError, KeyError, ValueError, TypeError):
        pass
    return {}, None


def _forecast(features, calendar, previous=(), dirty_from=None):
    predictions, rank_failures = walk_forward(features, calendar, previous, dirty_from)
    evaluation = evaluate(predictions)
    evaluation.update(minimum_training=TRAIN_MIN, minimum_scored=EVALUATION_MIN, rank_failures=rank_failures)
    return {"evaluation": evaluation, "predictions": predictions}


def _stock(source, symbol, fingerprints, previous, dirty_from):
    security = source.securities[symbol]
    board = security["board"]
    calendar = source.calendars[board]
    rows = source.bars.get(symbol, [])
    features = derive(rows, calendar, source.flow_scope_verified, previous.get("daily", ()), dirty_from)
    return {
        "symbol": symbol, "security": security, "board": board, "daily": features,
        "events": source.events.get(symbol, []), "quality": observed_quality(features, calendar),
        "flow_scope_verified": source.flow_scope_verified,
        **_forecast(features, calendar, previous.get("predictions", ()), dirty_from),
        **association_set(features, calendar),
        "zero_flow_sensitivity": zero_flow_sensitivity(features, calendar),
        "input_bar_digests": fingerprints,
    }


def _previous_stock(directory, symbol):
    if directory is not None:
        try:
            return read_json(directory / "stocks" / _filename(symbol))
        except (OSError, ValueError):
            pass
    return {}


def _reuse_stock_file(previous_path, next_path):
    try:
        os.link(previous_path, next_path)
    except OSError:
        next_path.write_bytes(previous_path.read_bytes())


def _stock_batch(source, directory, previous_manifest, previous_directory):
    series, individual, files, quality = {}, {}, {}, {}
    reused, recomputed = 0, 0
    for symbol, security in sorted(source.securities.items()):
        path = directory / "stocks" / _filename(symbol)
        old = _previous_stock(previous_directory, symbol)
        board = security["board"]
        fingerprints = {row["trading_date"]: digest(row) for row in source.bars.get(symbol, ())}
        if old and old["board"] == board and old["flow_scope_verified"] == source.flow_scope_verified:
            old_calendar = previous_manifest["calendars"][board]
            new_calendar = source.calendars[board]
            changes = (
                _first_change(old["input_bar_digests"], fingerprints),
                _first_change(dict.fromkeys(old_calendar, True), dict.fromkeys(new_calendar, True)),
            )
            dirty_from = min((day for day in changes if day is not None), default=None)
        else:
            dirty_from, old = None, {}
        if (old and dirty_from is None and old["security"] == security
                and old["events"] == source.events.get(symbol, [])):
            item = old
            _reuse_stock_file(previous_directory / "stocks" / path.name, path)
            reused += 1
        else:
            item = _stock(source, symbol, fingerprints, old, dirty_from)
            write_json(path, item)
            recomputed += 1
        series[symbol] = item["daily"]
        individual[symbol] = item["associations"][0]["pearson"]["r"]
        quality[symbol] = {key: value for key, value in item["quality"].items() if key != "missing_dates"}
        files[symbol] = path.relative_to(directory).as_posix()
    return series, individual, files, quality, {"reused_stocks": reused, "recomputed_stocks": recomputed}


def _quality_group(members, quality):
    valid, exclusions = Counter(), Counter()
    observations = sessions = with_data = 0
    for symbol in members:
        item = quality[symbol]
        valid.update(item["valid_counts"])
        exclusions.update(item["return_exclusions"])
        with_data += item["observed"] > 0
        observations += item["observed"]
        sessions += item["calendar_sessions"]
    return {"symbols": len(members), "symbols_with_bars": with_data, "observations": observations,
            "missing_symbol_sessions": sessions - observations,
            "valid_counts": dict(valid), "return_exclusions": dict(exclusions)}


def _group_batch(source, directory, series, individual, quality):
    groups, benchmarks = {}, {}
    boards, sectors = defaultdict(list), defaultdict(list)
    for symbol, security in source.securities.items():
        boards[security["board"]].append(symbol)
        if security.get("icb_name"):
            sectors[security["icb_name"]].append(symbol)
    dates = sorted({date for calendar in source.calendars.values() for date in calendar})
    scopes = [("market", "ALL", sorted(source.securities), dates)]
    for board, index in BENCHMARK.items():
        calendar = source.calendars[board]
        benchmarks[index] = index_features(source.indices, index, calendar)
        scopes.append(("exchange", board, sorted(boards[board]), calendar))
    scopes += [("sector", name, sorted(members), dates) for name, members in sorted(sectors.items())]
    for kind, name, members, calendar in scopes:
        key = f"{kind}:{name}"
        path = directory / "groups" / _filename(key)
        item = {
            "kind": kind, "name": name, "quality": _quality_group(members, quality),
            "scope": "current_ssi_universe", "basket_weighting": "equal_weight_when_eligible",
            "coverage_variants": {
                str(coverage): basket(members, series, calendar, coverage, source.flow_scope_verified)
                for coverage in SECTOR_COVERAGE
            },
        }
        if kind == "exchange":
            item["comparison"] = exchange_comparison(members, series, individual, benchmarks[BENCHMARK[name]])
        if kind in ("exchange", "sector"):
            variant = item["coverage_variants"]["0.5"]
            variant["forecast"] = _forecast(variant["daily"], calendar)
        write_json(path, item)
        groups[key] = path.relative_to(directory).as_posix()
    write_json(directory / "benchmarks.json", benchmarks)
    return groups


def _activate(output, manifest, snapshot, install_snapshot):
    def write_manifest(path):
        with NamedTemporaryFile(mode="w", encoding="utf-8", prefix="manifest-", suffix=".tmp",
                                dir=output, delete=False) as handle:
            pending = Path(handle.name)
        try:
            write_json(pending, manifest)
            pending.replace(path)
        finally:
            pending.unlink(missing_ok=True)

    # The exact-version manifest must be readable before the new snapshot is served.
    write_manifest(output / f"manifest-{manifest['snapshot_sha256']}.json")
    if install_snapshot is not None:
        Path(snapshot).replace(install_snapshot)
    write_manifest(output / "manifest.json")


def publish(database, snapshot, output, *, install_snapshot=None):
    output = Path(output).resolve()
    output.mkdir(parents=True, exist_ok=True)
    with session_lock(output / ".publish.lock"):
        previous, previous_directory = _previous(output)
        source = load_source(database, snapshot)
        if (previous and previous.get("group_forecast_version") == GROUP_FORECAST_VERSION
                and source.digest == previous["snapshot_sha256"]
                and all((previous_directory / name).is_file() for name in (
                    *previous["stocks"].values(), *previous["groups"].values(), previous["benchmarks"],
                ))):
            _activate(output, previous, snapshot, install_snapshot)
            return previous
        with TemporaryDirectory(prefix="research-", dir=output) as temporary:
            # Stage inside a temporary directory, then move the completed version out.
            staging = Path(temporary) / "version"
            (staging / "stocks").mkdir(parents=True)
            (staging / "groups").mkdir()
            series, individual, stocks, quality, build = _stock_batch(source, staging, previous, previous_directory)
            groups = _group_batch(source, staging, series, individual, quality)
            if snapshot_digest(snapshot) != source.digest:
                raise ValueError("Collector snapshot changed during research publication")
            generation = Path(temporary).name + "-published"
            manifest = {
                "schema_version": SCHEMA_VERSION, "method_version": METHOD_VERSION,
                "group_forecast_version": GROUP_FORECAST_VERSION,
                "generation": generation, "snapshot_sha256": source.digest,
                "snapshot_generated_at": source.generated_at, "units": UNITS,
                "quality": source.quality, "calendars": source.calendars,
                "calendar_sources": source.calendar_sources, "flow_scope_verified": source.flow_scope_verified,
                "stocks": stocks, "groups": groups, "benchmarks": "benchmarks.json", "build": build,
            }
            staging.rename(output / generation)
            _activate(output, manifest, snapshot, install_snapshot)
    return manifest


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--db", type=Path, default=ROOT / "collector/market.sqlite")
    parser.add_argument("--snapshot", type=Path, default=ROOT / "dist/data.json")
    parser.add_argument("--output", type=Path, default=ROOT / "dist/research")
    parser.add_argument("--install-snapshot", type=Path, help="Activate the staged snapshot after its artifacts are ready")
    args = parser.parse_args()
    manifest = publish(args.db, args.snapshot, args.output, install_snapshot=args.install_snapshot)
    print(json_text({"generation": manifest["generation"], "snapshot": manifest["snapshot_generated_at"],
                     "stocks": len(manifest["stocks"]), "groups": len(manifest["groups"]), **manifest["build"]}))


if __name__ == "__main__":
    main()

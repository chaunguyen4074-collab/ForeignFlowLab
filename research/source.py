"""Read and reconcile a published SSI snapshot with its SQLite source."""

from collections import Counter, defaultdict
from contextlib import closing
from dataclasses import dataclass
from hashlib import file_digest, sha256
import json
from pathlib import Path
import sqlite3

from collector.quality import NUMERIC_FIELDS, bar_issues, finite


BENCHMARK = {"HOSE": "VNINDEX", "HNX": "HNXINDEX", "UPCOM": "UPCOMINDEX"}
DERIVED = {"actions_checked", "corporate_event", "data_quality_issues"}


@dataclass
class Source:
    digest: str
    generated_at: str
    flow_scope_verified: bool
    securities: dict
    bars: dict
    calendars: dict
    calendar_sources: dict
    indices: dict
    events: dict
    quality: dict


def _records(db, table, published, key, derived=()):
    expected = {}
    for item in published:
        identifier = key(item)
        if identifier in expected:
            raise ValueError(f"Duplicate {table} key in snapshot: {identifier}")
        expected[identifier] = item
    for (payload,) in db.execute(f"SELECT payload FROM {table}"):
        row = json.loads(payload)
        identifier = key(row)
        item = expected.get(identifier)
        if item is None or {k: value for k, value in item.items() if k not in derived} != row:
            raise ValueError(f"Snapshot and SQLite disagree on {table}: {identifier}")
    if db.execute(f"SELECT COUNT(*) FROM {table}").fetchone()[0] != len(expected):
        raise ValueError(f"Snapshot and SQLite disagree on {table} count")
    return expected


def _event_key(row):
    return row["symbol"], row["exright_date"].replace("/", "-")[:10], row.get("event_title", "")


def _bar_groups(db, published, securities, checked, event_dates):
    bars = defaultdict(list)
    observations = Counter()
    completeness = Counter()
    issues = Counter()
    zeros = Counter()
    stored = iter(db.execute("SELECT symbol, day, payload FROM bars ORDER BY day, symbol"))
    previous = None
    for item in published:
        symbol, day = item["symbol"], item["trading_date"]
        # Collector snapshots are ordered by (day, symbol).
        if previous is not None and (day, symbol) <= previous:
            raise ValueError("Snapshot bars are out of collector order or contain duplicates")
        previous = (day, symbol)
        record = next(stored, None)
        if record is None or record[:2] != (symbol, day):
            raise ValueError(f"Snapshot and SQLite disagree on bar key: {symbol} {day}")
        if symbol not in securities or securities[symbol].get("board") not in BENCHMARK:
            raise ValueError(f"Missing or unsupported SSI board: {symbol}")
        row = json.loads(record[2])
        if row != {key: value for key, value in item.items() if key not in DERIVED}:
            raise ValueError(f"Snapshot and SQLite disagree on bar: {symbol} {day}")
        flags = bar_issues(row)
        event = (symbol, day) in event_dates
        if (item.get("actions_checked") is not (day in checked)
                or item.get("corporate_event") is not event
                or item.get("data_quality_issues", []) != flags):
            raise ValueError(f"Invalid snapshot quality flags: {symbol} {day}")
        bars[symbol].append(item)
        observations[securities[symbol]["board"], day] += 1
        issues.update(flags)
        for field in NUMERIC_FIELDS:
            value = row.get(field)
            if finite(value) and value >= 0:
                completeness[field] += 1
                if field.startswith("total_foreign_") and value == 0:
                    zeros[field] += 1
    if next(stored, None) is not None:
        raise ValueError("SQLite has bars outside the snapshot")
    return bars, observations, completeness, issues, zeros


def snapshot_digest(snapshot):
    with Path(snapshot).open("rb") as handle:
        return file_digest(handle, "sha256").hexdigest()


def load_source(database, snapshot):
    """Reject staged or mismatched snapshots instead of mixing data versions."""
    raw = Path(snapshot).read_bytes()
    digest = sha256(raw).hexdigest()
    data = json.loads(raw)
    del raw
    meta = data["meta"]
    run = meta.get("run", {})
    if meta.get("source") != "SSI FastConnect API V3" or meta.get("mode") != "ssi":
        raise ValueError("Research publication requires a saved SSI snapshot")
    if run.get("collection_status") not in {"finished", "source_rechecked", "finished_with_errors", "unknown"}:
        raise ValueError("Wait for a finalized collector snapshot before publishing research")
    uri = Path(database).resolve().as_uri() + "?mode=ro"
    with closing(sqlite3.connect(uri, uri=True, timeout=15)) as db:
        db.execute("BEGIN")
        securities = _records(db, "securities", data["securities"], lambda row: row["symbol"])
        indices = _records(db, "indices", data["indices"], lambda row: (row["symbol"], row["trading_date"]), ("return",))
        events = _records(db, "events", data["events"], _event_key)
        by_symbol = defaultdict(list)
        for (symbol, day, _), row in sorted(events.items()):
            by_symbol[symbol].append(row)
        checked = {day for (day,) in db.execute("SELECT day FROM action_checks")}
        bars, observations, completeness, issues, zeros = _bar_groups(
            db, data["rows"], securities, checked, {(symbol, day) for symbol, day, _ in events},
        )

    calendars = {}
    calendar_sources = {}
    for board, benchmark in BENCHMARK.items():
        index_days = {day for symbol, day in indices if symbol == benchmark}
        stock_days = {day for exchange, day in observations if exchange == board}
        calendars[board] = sorted(index_days | stock_days)
        calendar_sources[board] = {
            "benchmark": benchmark, "stock_only_dates": sorted(stock_days - index_days),
            "basis": "ssi_observed_index_and_stock_dates",
        }
    dates = sorted({day for _, day in observations})
    quality = {
        "observations": len(data["rows"]),
        "symbols": len(securities),
        "symbols_with_bars": len(bars),
        "sessions": len(dates),
        "first_date": dates[0] if dates else None,
        "last_date": dates[-1] if dates else None,
        "events": len(events),
        "index_rows": len(indices),
        "issue_counts": dict(issues),
        "field_valid_counts": dict.fromkeys(NUMERIC_FIELDS, 0) | completeness,
        "foreign_zero_counts": dict(zeros),
        "collection": {key: run[key] for key in (
            "collection_status", "requested", "successful", "errors",
            "actions_failed_windows", "index_errors",
        ) if key in run},
    }
    return Source(digest, meta["generated_at"], meta.get("flow_scope_verified") is True,
                  securities, dict(bars), calendars, calendar_sources, indices, dict(by_symbol), quality)

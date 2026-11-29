import itertools
import json
import sqlite3
from contextlib import closing
import unittest
from datetime import date, timedelta
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import patch

try:
    import numpy as np
    import scipy  # Ensure both optional research dependencies are available.
except ModuleNotFoundError as error:
    raise unittest.SkipTest("Install requirements-research.txt to run research tests") from error

from research.finance.features import derive
from research.finance.forecast import evaluate, walk_forward
from research.finance.groups import basket
from research.publish import publish, read_json
from research.data.source import snapshot_digest
from research.finance.statistics import correlation, ols_hac, pairs
from collector.sync import connect


def days(count):
    return [(date(2026, 1, 1) + timedelta(days=index)).isoformat() for index in range(count)]


def bar(day, close=100, **changes):
    return {"symbol": "AAA", "trading_date": day, "close_price": close, "open_price": close,
            "high_price": close, "low_price": close, "total_match": 10, "total_match_value": 1000,
            "total_foreign_buy": 5, "total_foreign_sell": 3, "total_foreign_buy_value": 500,
            "total_foreign_sell_value": 300, "actions_checked": True, "corporate_event": False, **changes}


class ResearchTests(unittest.TestCase):
    def test_feature_windows_events_and_unconfirmed_scope(self):
        calendar = days(26)
        rows = [bar(day, 100 + index) for index, day in enumerate(calendar)]
        rows[21]["corporate_event"] = True
        rows[23]["data_quality_issues"] = ["inconsistent_ohlc"]
        rows.pop(25)
        rows[0]["total_foreign_buy_value"] = None
        rows[1]["total_foreign_sell_value"] = 0
        calculated = derive(rows, calendar, False)
        self.assertIsNone(calculated[0]["net"])
        self.assertEqual(calculated[1]["net"], 500)
        self.assertTrue(calculated[1]["ambiguous_value_zero"])
        self.assertEqual(calculated[2]["net_volume"], 2)
        self.assertIsNone(calculated[20]["intensity"])
        self.assertAlmostEqual(calculated[20]["return"], 120 / 119 - 1)
        self.assertAlmostEqual(calculated[20]["momentum20"], .2)
        self.assertAlmostEqual(calculated[20]["volatility20"], np.std([1 / p for p in range(100, 120)], ddof=1))
        self.assertEqual(calculated[21]["return_reason"], "corporate_event")
        self.assertIsNone(calculated[22]["momentum20"])
        self.assertIsNone(calculated[23]["ohlc"])
        self.assertEqual(calculated[24]["return_reason"], "flagged_price")
        self.assertEqual(derive(rows[:3], calendar, True)[2]["intensity"], .2)

    def test_lag_three_aligns_dates_even_when_a_middle_row_is_missing(self):
        calendar = days(5)
        rows = [{"date": calendar[0], "net": 3},
                {"date": calendar[2], "return": .1}, {"date": calendar[3], "return": .2}]
        self.assertEqual(pairs(rows, calendar, "net", "return", 3), [(3, calendar[3], 3, .2)])
        self.assertEqual(pairs(rows, calendar, "net", "return", 1), [])

    def test_independent_scipy_and_statsmodels_fixture(self):
        ref = json.loads(Path(__file__).with_name("reference.json").read_text())
        for method in ("pearson", "spearman"):
            got = correlation(ref["pairs"], method)
            self.assertAlmostEqual(got["r"], ref[method][0], places=11)
            self.assertAlmostEqual(got["p"], ref[method][1], places=11)
        sample = [(i, *row) for i, row in enumerate(ref["rows"])]
        model = ols_hac(sample, ["x", "z"])
        self.assertAlmostEqual(model["r2"], ref["r2"], places=11)
        for i, coef in enumerate(model["coefficients"]):
            for key in ("b", "se", "p"):
                self.assertAlmostEqual(coef[key], ref[key][i], places=10)
            self.assertAlmostEqual(coef["low"], ref["ci"][i][0], places=10)
            self.assertAlmostEqual(coef["high"], ref["ci"][i][1], places=10)

    def test_hac_uses_session_distance_and_reports_unfit_samples(self):
        rng = np.random.default_rng(93)
        x, noise = rng.normal(size=(2, 60))
        y = .25 * x + noise
        contiguous = ols_hac(list(zip(range(60), y, x)), ["x"])
        gaps = ols_hac(list(zip(range(0, 240, 4), y, x)), ["x"])
        independent = ols_hac(list(zip(range(60), y, x)), ["x"], bandwidth=0)
        self.assertAlmostEqual(gaps["coefficients"][1]["b"], contiguous["coefficients"][1]["b"])
        self.assertAlmostEqual(gaps["coefficients"][1]["se"], independent["coefficients"][1]["se"])
        self.assertNotAlmostEqual(gaps["coefficients"][1]["se"], contiguous["coefficients"][1]["se"])
        self.assertEqual(ols_hac([(i, yi, 1) for i, yi in enumerate(y)], ["x"])["reason"], "singular_design")
        self.assertEqual(ols_hac([(0, 1, 2)], ["x"])["reason"], "insufficient_rows")

    def test_basket_uses_same_members_and_reports_missing_group_variables(self):
        calendar = days(2)
        stocks = {
            "A": [{"date": calendar[0], "return": .02, "net": 10, "net_volume": 2,
                   "buy": 15, "sell": 5, "volume": 100, "value": 1000}],
            "B": [{"date": calendar[0], "return": None, "net": 30, "net_volume": 3,
                   "buy": 35, "sell": 5, "volume": 300, "value": 3000}],
        }
        full = basket(["A", "B"], stocks, calendar, 1, False)
        sample = basket(["A", "B"], stocks, calendar, .5, False)
        self.assertIsNone(full["daily"][0]["net"])
        self.assertEqual(sample["daily"][0]["net"], 10)
        self.assertEqual(sample["daily"][0]["return"], .02)
        self.assertIsNone(sample["daily"][0]["intensity"])
        self.assertIsNone(sample["daily"][1]["net"])

    def test_walk_forward_preserves_unscored_forecasts_and_reuses_unchanged_prefix(self):
        calendar = days(150)
        rng = np.random.default_rng(42)
        actual, vol, value, net = rng.normal(size=(4, len(calendar)))
        rows = [{"date": day, "return": ret / 100, "volatility20": abs(sigma) / 100,
                 "value": np.exp(size), "net": flow * 1e9}
                for day, ret, sigma, size, flow in zip(calendar, actual, vol, value, net)]
        rows[100]["return"] = None
        rows[100]["return_reason"] = "corporate_event"
        old, _ = walk_forward(rows[:120], calendar[:120])
        full, _ = walk_forward(rows, calendar)
        incremental, _ = walk_forward(rows, calendar, old, calendar[120])
        self.assertEqual(incremental, full)
        unscored = next(row for row in full if row["target"] == calendar[100])
        self.assertIsNone(unscored["actual"])
        self.assertEqual(unscored["unscored_reason"], "corporate_event")
        self.assertTrue(all(row["train_last_target"] <= row["origin"] < row["target"] for row in full))
        self.assertEqual(evaluate(full)["status"], "exploratory")
        self.assertEqual(evaluate(full)["unscored"], 1)
        self.assertEqual(sum(period["n"] for period in evaluate(full)["periods"]), evaluate(full)["n"])
        self.assertEqual(evaluate(list(itertools.islice(full, 5)))["status"], "insufficient_evaluation")

    def test_publish_is_atomic_and_incremental_for_new_and_revised_bars(self):
        calendar = days(130)
        security = {"symbol": "AAA", "board": "HOSE", "icb_name": "Test industry"}
        rows = [bar(day, 100 + index % 17, total_match_value=1000 + (index * 31) % 167,
                    total_foreign_buy_value=500 + (index * 13) % 131)
                for index, day in enumerate(calendar)]
        with TemporaryDirectory() as directory:
            base = Path(directory)
            database, snapshot, output = base / "market.sqlite", base / "data.json", base / "results"
            with closing(connect(database)) as db:
                db.execute("INSERT INTO securities VALUES (?, ?)", ("AAA", json.dumps(security)))
                db.commit()

            def save_fixture(count):
                with closing(sqlite3.connect(database)) as db:
                    db.executemany("INSERT OR REPLACE INTO bars VALUES (?, ?, ?)", [
                        ("AAA", row["trading_date"], json.dumps({
                            key: value for key, value in row.items() if key not in ("actions_checked", "corporate_event")
                        })) for row in rows[:count]
                    ])
                    db.executemany("INSERT OR IGNORE INTO action_checks VALUES (?)", [(day,) for day in calendar[:count]])
                    db.commit()
                snapshot.write_text(json.dumps({
                    "meta": {"mode": "ssi", "source": "SSI FastConnect API V3", "generated_at": calendar[count - 1],
                             "flow_scope_verified": False, "run": {"collection_status": "finished"}},
                    "rows": rows[:count], "securities": [security], "indices": [], "events": [],
                }), encoding="utf-8")

            def stock(path, manifest):
                return read_json(path / manifest["generation"] / manifest["stocks"]["AAA"])

            save_fixture(122)
            checksums = [snapshot_digest(path) for path in (database, snapshot)]
            first = publish(database, snapshot, output)
            active_snapshot = base / 'active.json'
            active_snapshot.write_bytes(snapshot.read_bytes())
            first_index = output / f"manifest-{first['snapshot_sha256']}.json"
            self.assertEqual(read_json(first_index), first)
            self.assertEqual(checksums, [snapshot_digest(path) for path in (database, snapshot)])
            self.assertEqual(first, publish(database, snapshot, output))
            original = stock(output, first)
            self.assertTrue(original["predictions"])
            group = read_json(output / first["generation"] / first["groups"]["exchange:HOSE"])
            self.assertEqual(first["group_forecast_version"], 1)
            coverage = group["coverage_variants"]["0.5"]
            self.assertTrue(coverage["forecast"]["predictions"])
            self.assertNotIn("forecast", group["coverage_variants"]["0.8"])
            for forecast in coverage["forecast"]["predictions"]:
                target = forecast["target_ordinal"]
                self.assertEqual(forecast["origin"], coverage["daily"][target - 1]["date"])
                self.assertEqual(forecast["target"], coverage["daily"][target]["date"])
                self.assertLessEqual(forecast["train_last_target"], forecast["origin"])

            save_fixture(130)
            with patch("research.publish._group_batch", side_effect=OSError("test publication failure")):
                with self.assertRaises(OSError):
                    publish(database, snapshot, output, install_snapshot=active_snapshot)
            self.assertEqual(read_json(output / "manifest.json"), first)
            self.assertEqual(snapshot_digest(active_snapshot), first['snapshot_sha256'])
            second = publish(database, snapshot, output, install_snapshot=active_snapshot)
            self.assertFalse(snapshot.exists())
            self.assertEqual(snapshot_digest(active_snapshot), second['snapshot_sha256'])
            self.assertEqual(read_json(first_index), first)
            self.assertEqual(read_json(output / f"manifest-{second['snapshot_sha256']}.json"), second)
            after_append = stock(output, second)
            self.assertEqual(after_append["predictions"][:len(original["predictions"])], original["predictions"])
            self.assertNotEqual(second["snapshot_sha256"], first["snapshot_sha256"])

            rows[114]["total_foreign_buy_value"] += 10
            save_fixture(130)
            revised = publish(database, snapshot, output)
            cold_path = base / "cold"
            cold = publish(database, snapshot, cold_path)
            self.assertEqual(stock(output, revised), stock(cold_path, cold))
            self.assertEqual(stock(output, first), original)
            self.assertEqual(revised["quality"]["observations"], 130)
            with closing(sqlite3.connect(database)) as db:
                db.execute("DELETE FROM bars WHERE day = ?", (calendar[-1],))
                db.commit()
            with self.assertRaisesRegex(ValueError, "disagree"):
                publish(database, snapshot, output)
            self.assertEqual(read_json(output / "manifest.json"), revised)

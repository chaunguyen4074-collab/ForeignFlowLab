"""End-of-day expanding-window forecasts and paired error summaries."""

from math import log, sqrt
from statistics import mean

import numpy as np
from scipy import stats

from collector.quality import finite
from research.finance.statistics import HAC_BANDWIDTH, fit_design


TRAIN_MIN = 80
EVALUATION_MIN = 40


def _features(row):
    if row is None:
        return None
    values = [row.get(key) for key in ("return", "volatility20", "value", "net")]
    if not all(finite(value) for value in values) or values[2] <= 0:
        return None
    ret, vol, value, net = values
    return ret, vol, log(value), net / 1e9


def _predict(x, y, next_x):
    solution = fit_design(x, y)
    if solution is None:
        return None
    _, beta, transform = solution
    return float(np.r_[1.0, next_x] @ transform @ beta)


def walk_forward(rows, calendar, previous=(), dirty_from=None, minimum_training=TRAIN_MIN):
    by_day = {row["date"]: row for row in rows}
    old_by_target = {row["target"]: row for row in previous}
    issued = []
    train_x = []
    train_y = []
    train_dates = []
    last_x = None
    rank_failures = 0

    for target_ordinal, (origin, target) in enumerate(zip(calendar, calendar[1:]), 1):
        origin_return = by_day.get(origin, {}).get("return")
        if last_x is not None and finite(origin_return):
            train_x.append(last_x)
            train_y.append(origin_return)
            train_dates.append(origin)
        current_x = _features(by_day.get(origin))
        last_x = current_x
        if current_x is None or len(train_y) < minimum_training:
            continue
        if dirty_from is not None and target < dirty_from:
            if target in old_by_target:
                issued.append(old_by_target[target])
            else:
                rank_failures += 1
            continue
        x, y = np.asarray(train_x), np.asarray(train_y)
        baseline = _predict(x[:, :3], y, current_x[:3])
        extended = _predict(x, y, current_x)
        if baseline is None or extended is None:
            rank_failures += 1
            continue
        realized = by_day.get(target, {}).get("return")
        issued.append({
            "origin": origin, "target": target, "train_first_target": train_dates[0],
            "train_last_target": train_dates[-1], "train_n": len(train_y), "target_ordinal": target_ordinal,
            "baseline": baseline, "extended": extended, "actual": realized,
            "unscored_reason": (None if finite(realized) else
                                by_day.get(target, {}).get("return_reason") or "missing_target_session"),
        })
    return issued, rank_failures


def _metrics(rows):
    result = {"first": rows[0]["target"] if rows else None, "last": rows[-1]["target"] if rows else None,
              "n": len(rows), "zero": None, "baseline": None, "extended": None,
              "delta_mae": None, "delta_rmse": None}
    if not rows:
        return result
    for model in ("zero", "baseline", "extended"):
        errors = [row["actual"] - row.get(model, 0) for row in rows]
        result[model] = {"mae": mean(abs(error) for error in errors),
                         "rmse": sqrt(mean(error ** 2 for error in errors))}
    for metric in ("mae", "rmse"):
        result[f"delta_{metric}"] = result["extended"][metric] - result["baseline"][metric]
    return result


def _paired_intervals(rows):
    """Descriptive HAC intervals for paired losses on the observed forecast path."""
    n = len(rows)
    base = [row["actual"] - row["baseline"] for row in rows]
    extended = [row["actual"] - row["extended"] for row in rows]
    losses = {
        "absolute_loss_delta": [abs(new) - abs(old) for old, new in zip(base, extended)],
        "squared_loss_delta": [new ** 2 - old ** 2 for old, new in zip(base, extended)],
    }
    bandwidth = HAC_BANDWIDTH
    critical = float(stats.t.ppf(.975, n - 1))
    result = {"method": "paired_mean_loss_bartlett_hac_session_distance", "bandwidth": bandwidth}
    for name, values in losses.items():
        average = mean(values)
        centered = {row["target_ordinal"]: value - average for row, value in zip(rows, values)}
        meat = sum(value ** 2 for value in centered.values())
        for lag in range(1, bandwidth + 1):
            meat += 2 * (1 - lag / (bandwidth + 1)) * sum(
                value * centered.get(day - lag, 0) for day, value in centered.items()
            )
        error = sqrt(max(0.0, meat) / (n * (n - 1)))
        result[name] = {"mean": average, "se": error, "low": average - critical * error,
                        "high": average + critical * error}
    return result


def evaluate(predictions, minimum_evaluation=EVALUATION_MIN):
    eligible = [row for row in predictions if finite(row["actual"])]
    midpoint = len(eligible) // 2
    metrics = _metrics(eligible)
    state = "exploratory" if len(eligible) >= minimum_evaluation else "insufficient_evaluation"
    return {
        **metrics, "status": state, "issued": len(predictions), "unscored": len(predictions) - len(eligible),
        "periods": [_metrics(eligible[:midpoint]), _metrics(eligible[midpoint:])],
        "paired_loss_intervals": _paired_intervals(eligible) if state == "exploratory" else None,
        "evidence_status": "retrospective_exploratory",
    }

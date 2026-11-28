"""Sample construction and inference for daily SSI research series."""

from itertools import combinations
from math import sqrt

import numpy as np
from scipy import stats

from collector.quality import finite


LAGS = (0, 1, 3)
HAC_BANDWIDTH = 3
MIN_REGRESSION = 30
FLOW = ("net", "net_volume", "intensity")
MATRIX_FIELDS = ("return", "net", "net_volume", "intensity", "volume", "value", "volatility20", "momentum20")


def pairs(rows, calendar, predictor, outcome, horizon=0):
    by_day = {row["date"]: row for row in rows}
    result = []
    for position, day in enumerate(calendar):
        end = position + horizon
        if not 0 <= end < len(calendar):
            continue
        date = calendar[end]
        x = by_day.get(day, {}).get(predictor)
        y = by_day.get(date, {}).get(outcome)
        if finite(x) and finite(y):
            result.append((end, date, x, y))
    return result


def correlation(sample, method):
    n = len(sample)
    result = {"n": n, "r": None, "p": None, "reason": "insufficient_pairs"}
    if n < 3:
        return result
    x, y = np.asarray(sample, dtype=float).T
    if method == "spearman":
        x, y = stats.rankdata(x), stats.rankdata(y)
    x, y = x - x.mean(), y - y.mean()
    denominator = np.linalg.norm(x) * np.linalg.norm(y)
    if not denominator:
        return {**result, "reason": "constant_input"}
    r = float(np.clip((x @ y) / denominator, -1, 1))
    p = 0.0 if abs(r) == 1 else float(2 * stats.t.sf(abs(r) * sqrt((n - 2) / (1 - r * r)), n - 2))
    return {"n": n, "r": r, "p": p, "reason": None}


def _holm(results):
    ordered = sorted((item for item in results if item["p"] is not None), key=lambda item: item["p"])
    largest = 0.0
    for index, item in enumerate(ordered):
        largest = max(largest, min(1.0, (len(ordered) - index) * item["p"]))
        item["p_holm"] = largest


def fit_design(x, y):
    """Fit with predictor scaling and return the original-unit back transform."""
    centered = x - x.mean(axis=0)
    scale = np.linalg.norm(centered, axis=0)
    if np.any(scale == 0):
        return None
    design = np.column_stack((np.ones(len(x)), centered / scale))
    beta, _, rank, _ = np.linalg.lstsq(design, y, rcond=None)
    if rank != design.shape[1]:
        return None
    transform = np.diag([1.0, *(1 / scale)])
    transform[0, 1:] = -x.mean(axis=0) / scale
    return design, beta, transform


def ols_hac(sample, names, bandwidth=HAC_BANDWIDTH):
    """Sample rows are (session ordinal, y, x1, ...), sorted by session."""
    n, k = len(sample), len(names) + 1
    result = {
        "n": n, "bandwidth": bandwidth, "method": "ols_newey_west_bartlett_session_distance",
        "reason": None, "r2": None, "coefficients": [],
    }
    if n < max(MIN_REGRESSION, k + 5):
        return {**result, "reason": "insufficient_rows"}
    positions = np.asarray([item[0] for item in sample], dtype=int)
    if np.any(np.diff(positions) <= 0):
        raise ValueError("OLS requires ascending unique session ordinals")
    y, *predictors = np.asarray([item[1:] for item in sample], dtype=float).T
    total = float(np.sum((y - y.mean()) ** 2))
    if not total:
        return {**result, "reason": "constant_outcome"}
    solution = fit_design(np.column_stack(predictors), y)
    if solution is None:
        return {**result, "reason": "singular_design"}
    design, beta, transform = solution
    residuals = y - design @ beta
    scores = design * residuals[:, None]
    meat = scores.T @ scores
    for lag in range(1, bandwidth + 1):
        targets = positions + lag
        match = np.searchsorted(positions, targets)
        present = (match < n) & (positions[np.minimum(match, n - 1)] == targets)
        lagged = scores[match[present]].T @ scores[present]
        meat += (1 - lag / (bandwidth + 1)) * (lagged + lagged.T)
    _, upper = np.linalg.qr(design, mode="reduced")
    inverse = np.linalg.solve(upper, np.eye(k))
    sandwich = transform @ inverse @ inverse.T
    covariance = (sandwich @ meat @ sandwich.T) * (n / (n - k))
    estimates = transform @ beta
    standard_errors = np.sqrt(np.maximum(np.diag(covariance), 0))
    critical = float(stats.t.ppf(.975, n - k))
    for name, estimate, error in zip(("intercept", *names), estimates, standard_errors):
        if error > 0:
            p = float(2 * stats.t.sf(abs(estimate / error), n - k))
            low, high = float(estimate - critical * error), float(estimate + critical * error)
        else:
            p, low, high = None, None, None
        result["coefficients"].append({
            "name": name, "b": float(estimate), "se": float(error), "p": p,
            "low": low, "high": high,
        })
    result["r2"] = 1 - float(residuals @ residuals) / total
    return result


def scale_flow(key, value):
    return value / 1e9 if key == "net" else value


def _association(rows, calendar, predictor, outcome, horizon=0, model=False, controlled=False):
    sample = pairs(rows, calendar, predictor, outcome, horizon)
    xy = [(x, y) for _, _, x, y in sample]
    item = {
        "predictor": predictor, "outcome": outcome, "horizon": horizon,
        "pearson": correlation(xy, "pearson"), "spearman": correlation(xy, "spearman"),
    }
    if model:
        item["ols"] = ols_hac(
            [(position, y, scale_flow(predictor, x)) for position, _, x, y in sample], [predictor]
        )
    if controlled:
        by_day = {row["date"]: row for row in rows}
        aligned = []
        for position, _, x, y in sample:
            last_return = by_day[calendar[position - horizon]].get("return")
            if finite(last_return):
                aligned.append((position, y, scale_flow(predictor, x), last_return))
        item["controlled"] = ols_hac(aligned, [predictor, "return_at_origin"])
        item["on_controlled_sample"] = ols_hac([row[:3] for row in aligned], [predictor])
    return item


def association_set(rows, calendar, with_matrix=False):
    associations = [
        _association(rows, calendar, key, "return", lag, model=(key == "net"),
                     controlled=(key == "net" and lag > 0))
        for key in FLOW for lag in LAGS
    ]
    associations += [
        _association(rows, calendar, "net", outcome, model=outcome == "volatility20")
        for outcome in ("volume", "value", "volatility20")
    ]
    associations.append(_association(rows, calendar, "momentum20", "net", 1))
    for method in ("pearson", "spearman"):
        _holm([item[method] for item in associations])
    primary = []
    for item in associations:
        for key in ("ols", "controlled"):
            model = item.get(key)
            if model and model["coefficients"]:
                primary.append(model["coefficients"][1])
    _holm(primary)
    for item in associations:
        model = item.get("ols")
        if model is None:
            continue
        if model["reason"]:
            item["evidence"] = "insufficient_data" if model["reason"] == "insufficient_rows" else "not_estimable"
            continue
        coefficient = model["coefficients"][1]
        adjusted_p = coefficient.get("p_holm")
        item["evidence"] = "no_statistical_evidence"
        if adjusted_p is None:
            item["evidence"] = "not_estimable"
        elif adjusted_p <= .05:
            item["evidence"] = "positive_association" if coefficient["b"] > 0 else "negative_association"
    midpoint = len(calendar) // 2
    sample = pairs(rows, calendar, "net", "return")
    periods = []
    for subset in (calendar[:midpoint], calendar[midpoint:]):
        if subset:
            first, last = subset[0], subset[-1]
            periods.append({"first": first, "last": last, **correlation(
                [(x, y) for _, date, x, y in sample if first <= date <= last], "pearson"
            )})
    result = {"associations": associations, "same_session_subperiods": periods}
    if with_matrix:
        result["matrix"] = [
            _association(rows, calendar, x, y) for x, y in combinations(MATRIX_FIELDS, 2)
        ]
        for method in ("pearson", "spearman"):
            _holm([item[method] for item in result["matrix"]])
    return result


def zero_flow_sensitivity(rows, calendar):
    """Retain missing and observed dates while excluding ambiguous zero flow legs."""
    restricted = [
        {**row, "net": None} if row["ambiguous_value_zero"] else row
        for row in rows
    ]
    return [_association(restricted, calendar, "net", "return", lag, model=True) for lag in LAGS]

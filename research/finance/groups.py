"""Coverage-aware ICB, exchange and market aggregates of study variables."""

from collections import Counter, defaultdict
from statistics import mean, median

from collector.quality import finite
from research.finance.features import nonnegative, rolling_returns
from research.finance.statistics import association_set, correlation


SECTOR_COVERAGE = (1.0, 0.8, 0.5)
SUM_KEYS = ("net", "net_volume", "buy", "sell", "volume", "value")


def observed_quality(features, calendar):
    count = Counter()
    missed = []
    by_day = {row["date"]: row for row in features}
    for day in calendar:
        row = by_day.get(day)
        if row is None:
            missed.append(day)
            continue
        count.update(key for key, value in row.items() if finite(value))
    return {"observed": len(features), "calendar_sessions": len(calendar), "missing_dates": missed,
            "valid_counts": dict(count),
            "return_exclusions": dict(Counter(row["return_reason"] for row in features if row["return_reason"]))}


def _sum_complete(rows, key):
    values = [row[key] for row in rows]
    return sum(values) if values and all(finite(value) for value in values) else None


def basket(members, series, calendar, minimum_coverage, flow_scope_verified):
    eligible = defaultdict(list)
    observed_counts = Counter()
    for symbol in members:
        for row in series.get(symbol, ()):
            observed_counts[row["date"]] += 1
            if finite(row["net"]) and finite(row["return"]):
                eligible[row["date"]].append(row)
    daily = []
    returns = []
    for day in calendar:
        available = eligible[day]
        coverage = len(available) / len(members) if members else None
        included = bool(available) and coverage >= minimum_coverage
        selected = available if included else ()
        values = {key: _sum_complete(selected, key) for key in SUM_KEYS}
        turnover = nonnegative(values["value"])
        ret = mean(row["return"] for row in selected) if included else None
        returns.append(ret)
        momentum, volatility = rolling_returns(returns[-20:])
        daily.append({
            "date": day, "n": len(available), "coverage": coverage, "included": included,
            "observed": observed_counts[day], **values,
            "intensity": values["net"] / turnover if included and flow_scope_verified and turnover else None,
            "return": ret, "volatility20": volatility, "momentum20": momentum,
        })
    return {
        "member_count": len(members), "minimum_coverage": minimum_coverage,
        "symbols_with_data": sum(bool(series.get(symbol)) for symbol in members),
        "observations": sum(observed_counts.values()), "daily": daily,
        **association_set(daily, calendar, with_matrix=True),
    }


def exchange_comparison(members, series, individual, benchmark):
    constituents = [individual[symbol] for symbol in members if finite(individual.get(symbol))]
    net_by_day = defaultdict(list)
    for symbol in members:
        for row in series.get(symbol, ()):
            if finite(row["net"]):
                net_by_day[row["date"]].append(row["net"])
    full = []
    for row in benchmark:
        available = net_by_day.get(row["date"], ())
        if available and len(available) == len(members) and finite(row["return"]):
            full.append((sum(available), row["return"]))
    return {
        "member_count": len(members), "individual_n": len(constituents),
        "individual_pearson_median": median(constituents) if constituents else None,
        "net_and_index": {"pearson": correlation(full, "pearson"), "spearman": correlation(full, "spearman")},
    }

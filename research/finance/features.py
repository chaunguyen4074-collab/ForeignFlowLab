"""Time-aligned research variables. All prices are unadjusted SSI observations."""

from math import prod
from statistics import stdev

from collector.quality import finite


WINDOW = 20
PRICE_FLAGS = {"inconsistent_ohlc", "invalid_close_price", "missing_close_price", "traded_without_close"}
OHLC = ("open_price", "high_price", "low_price", "close_price")


def nonnegative(value):
    return value if finite(value) and value >= 0 else None


def difference(buy, sell):
    return buy - sell if buy is not None and sell is not None else None


def return_transition(row, previous):
    if row is None or previous is None:
        return None, "missing_session"
    if not row.get("actions_checked"):
        return None, "actions_unchecked"
    if row.get("corporate_event"):
        return None, "corporate_event"
    if any(PRICE_FLAGS.intersection(bar.get("data_quality_issues", ())) for bar in (row, previous)):
        return None, "flagged_price"
    if any(not nonnegative(bar.get("total_match")) for bar in (row, previous)):
        return None, "no_trade"
    if any(not nonnegative(bar.get("close_price")) for bar in (row, previous)):
        return None, "invalid_close"
    return row["close_price"] / previous["close_price"] - 1, None


def rolling_returns(values):
    if len(values) != WINDOW or any(value is None for value in values):
        return None, None
    return prod(1 + value for value in values) - 1, stdev(values)


def derive(rows, calendar, verified, previous_features=(), dirty_from=None):
    """Reuse the unchanged prefix of a previously published series."""
    by_day = {row["trading_date"]: row for row in rows}
    existing = {row["date"]: row for row in previous_features}
    features = []
    returns = {}
    running_net = None
    net_count = 0
    for position, day in enumerate(calendar):
        row = by_day.get(day)
        if row is None:
            continue
        if dirty_from is not None and day < dirty_from and day in existing:
            feature = existing[day]
            returns[day] = feature["return"]
            running_net, net_count = feature["observed_cumulative_net"], feature["cumulative_net_n"]
            features.append(feature)
            continue
        previous = by_day.get(calendar[position - 1]) if position else None
        ret, reason = return_transition(row, previous)
        # The first day has no predecessor even if there are more calendar dates in future snapshots.
        if not position:
            reason = "no_previous_session"
        returns[day] = ret
        cumulative, volatility = rolling_returns(
            [returns.get(date) for date in calendar[max(0, position - WINDOW + 1):position + 1]]
        )
        buy, sell, buy_volume, sell_volume = (
            nonnegative(row.get(field)) for field in (
                "total_foreign_buy_value", "total_foreign_sell_value", "total_foreign_buy", "total_foreign_sell",
            )
        )
        net = difference(buy, sell)
        net_volume = difference(buy_volume, sell_volume)
        if net is not None:
            running_net = (running_net or 0) + net
            net_count += 1
        volume = nonnegative(row.get("total_match"))
        value = nonnegative(row.get("total_match_value"))
        last_volume = nonnegative(previous.get("total_match")) if previous else None
        last_value = nonnegative(previous.get("total_match_value")) if previous else None
        ohlc = [nonnegative(row.get(field)) for field in OHLC]
        ohlc_valid = all(ohlc) and not PRICE_FLAGS.intersection(row.get("data_quality_issues", ()))
        features.append({
            "date": day, "close": row.get("close_price"), "ohlc": ohlc if ohlc_valid else None,
            "volume": volume, "value": value,
            "volume_change": difference(volume, last_volume),
            "value_change": difference(value, last_value),
            "volume_growth": volume / last_volume - 1 if volume is not None and last_volume else None,
            "value_growth": value / last_value - 1 if value is not None and last_value else None,
            "buy": buy, "sell": sell, "buy_volume": buy_volume, "sell_volume": sell_volume,
            "net": net, "net_volume": net_volume,
            "intensity": net / value if verified and net is not None and value else None,
            "intensity_reason": (
                "flow_scope_unverified" if not verified else
                "flow_missing" if net is None else "nonpositive_turnover" if not value else None
            ),
            "ambiguous_value_zero": buy == 0 or sell == 0,
            "ambiguous_volume_zero": buy_volume == 0 or sell_volume == 0,
            "observed_cumulative_net": running_net, "cumulative_net_n": net_count,
            "return": ret, "return_reason": reason, "cumulative_return20": cumulative,
            "momentum20": cumulative, "volatility20": volatility,
            "event": row.get("corporate_event", False),
            "quality_flags": row.get("data_quality_issues", []),
        })
    return features


def index_features(indices, symbol, calendar):
    returns = {}
    result = []
    for position, day in enumerate(calendar):
        row = indices.get((symbol, day))
        previous = indices.get((symbol, calendar[position - 1])) if position else None
        price = nonnegative(row.get("close_price")) if row else None
        last = nonnegative(previous.get("close_price")) if previous else None
        ret = price / last - 1 if price and last else None
        returns[day] = ret
        _, volatility = rolling_returns(
            [returns.get(date) for date in calendar[max(0, position - WINDOW + 1):position + 1]]
        )
        result.append({"date": day, "close": price, "return": ret, "volatility20": volatility})
    return result

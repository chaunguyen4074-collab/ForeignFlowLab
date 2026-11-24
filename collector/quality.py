"""Deterministic validation; never infer replacement market prices."""
import math
from datetime import date

NUMERIC_FIELDS = ('open_price', 'high_price', 'low_price', 'close_price', 'total_match',
                  'total_match_value', 'total_foreign_buy', 'total_foreign_sell',
                  'total_foreign_buy_value', 'total_foreign_sell_value')


def finite(value):
    return isinstance(value, (int, float)) and not isinstance(value, bool) and math.isfinite(value)


def bar_issues(row):
    issues = []
    try:
        day = row['trading_date']
        if date.fromisoformat(day).isoformat() != day:
            raise ValueError('date')
    except (KeyError, TypeError, ValueError):
        issues.append('invalid_date')
    if not isinstance(row.get('symbol'), str) or not row['symbol'].strip():
        issues.append('invalid_symbol')
    for key in NUMERIC_FIELDS:
        if key not in row or row[key] is None:
            issues.append('missing_' + key)
        elif not finite(row[key]) or row[key] < 0:
            issues.append('invalid_' + key)
    prices = [row.get(k) for k in ('open_price', 'high_price', 'low_price', 'close_price')]
    if all(finite(v) and v > 0 for v in prices):
        opening, high, low, close = prices
        if high < max(opening, low, close) or low > min(opening, high, close):
            issues.append('inconsistent_ohlc')
    if finite(row.get('total_match')) and row['total_match'] > 0:
        if not finite(row.get('close_price')) or row['close_price'] <= 0:
            issues.append('traded_without_close')
    return issues

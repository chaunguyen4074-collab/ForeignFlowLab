"""Market-wide closures announced for the Vietnamese equity market."""

from datetime import date


# HOSE annual calendar: https://www.hsx.vn/vi/tin-tuc/hose-thong-bao-lich-nghi-giao-dich-nam-2026/2437411
# HNX notice citing VNX for 24 November: https://knowledge.hnx.vn/vi-vn/chi-tiet-lich-nghi-gd-60023839.html
MARKET_HOLIDAYS = frozenset(date(2026, month, day) for month, day in (
    (1, 1), (1, 2), (2, 16), (2, 17), (2, 18), (2, 19), (2, 20),
    (4, 27), (4, 30), (5, 1), (8, 31), (9, 1), (9, 2), (11, 24),
))


def is_trading_day(day):
    return day.weekday() < 5 and day not in MARKET_HOLIDAYS

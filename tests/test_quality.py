import unittest
from collector.quality import bar_issues


def valid_row():
    return dict(symbol='A', trading_date='2026-11-16', open_price=100, high_price=110,
                low_price=90, close_price=105, total_match=100, total_match_value=10500,
                total_foreign_buy=0, total_foreign_sell=0,
                total_foreign_buy_value=0, total_foreign_sell_value=0)


class QualityTests(unittest.TestCase):
    def test_zero_foreign_flow_is_valid_and_not_replaced(self):
        self.assertEqual(bar_issues(valid_row()), [])

    def test_flags_source_inconsistency_without_changing_values(self):
        row = valid_row()
        row['open_price'] = 120
        self.assertIn('inconsistent_ohlc', bar_issues(row))
        self.assertEqual(row['open_price'], 120)

    def test_invalid_dates_nonfinite_negative_and_missing_values(self):
        row = valid_row()
        row.update(trading_date='2026-02-30', close_price=float('nan'), total_match=-1)
        del row['total_foreign_buy_value']
        issues = bar_issues(row)
        for issue in ('invalid_date', 'invalid_close_price', 'invalid_total_match', 'missing_total_foreign_buy_value'):
            self.assertIn(issue, issues)

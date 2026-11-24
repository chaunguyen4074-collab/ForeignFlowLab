import importlib.util
import sqlite3
import sys
import unittest
from contextlib import closing
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'collector'))
spec = importlib.util.spec_from_file_location('repair_data', ROOT / 'collector/repair_data.py')
repair = importlib.util.module_from_spec(spec)
spec.loader.exec_module(repair)


class RepairTests(unittest.TestCase):
    def test_source_rows_are_idempotent_and_unrelated_symbols_are_rejected(self):
        report = {'rows_added':0, 'rows_updated':0}
        with closing(repair.connect(':memory:')) as db:
            row = {'symbol':'FPT','trading_date':'2026/11/17','close_price':100}
            repair.store_rows(db,[row,dict(row,symbol='VNINDEX')],{'FPT'},'2026-11-17','2026-11-17',report)
            repair.store_rows(db,[row],{'FPT'},'2026-11-17','2026-11-17',report)
            self.assertEqual(db.execute('SELECT COUNT(*) FROM bars').fetchone()[0],1)
            self.assertEqual(report,{'rows_added':1,'rows_updated':0})
            repair.store_rows(db,[dict(row,close_price=101)],{'FPT'},'2026-11-17','2026-11-17',report)
            self.assertEqual(report['rows_updated'],1)

    def test_impossible_dates_do_not_enter_database(self):
        report = {'rows_added':0, 'rows_updated':0}
        with closing(repair.connect(':memory:')) as db:
            repair.store_rows(db,[{'symbol':'FPT','trading_date':'2026-02-30'}],
                              {'FPT'},'2026-01-01','2026-12-31',report)
            self.assertEqual(db.execute('SELECT COUNT(*) FROM bars').fetchone()[0],0)

    def test_nonfinite_and_negative_source_values_cannot_overwrite_saved_prices(self):
        report = {'rows_added':0,'rows_updated':0}
        with closing(repair.connect(':memory:')) as db:
            valid = {'symbol':'FPT','trading_date':'2026-11-17','close_price':100}
            repair.store_rows(db,[valid],{'FPT'},'2026-11-17','2026-11-17',report)
            for value in (float('nan'),float('inf'),-100):
                repair.store_rows(db,[dict(valid,close_price=value)],{'FPT'},'2026-11-17','2026-11-17',report)
            self.assertEqual(report['rejected_rows'],3)
            self.assertEqual(report['rows_updated'],0)

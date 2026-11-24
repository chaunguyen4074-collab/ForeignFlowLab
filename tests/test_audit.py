import importlib.util
import json
import tempfile
import unittest
from contextlib import closing
from pathlib import Path
from unittest.mock import patch

from collector.sync import connect, upsert

ROOT = Path(__file__).resolve().parents[1]
spec=importlib.util.spec_from_file_location('quality_audit',ROOT/'collector/audit.py')
audit=importlib.util.module_from_spec(spec)
spec.loader.exec_module(audit)


class AuditTests(unittest.TestCase):
    def test_reports_price_errors_internal_gaps_and_missing_index_sessions(self):
        with tempfile.TemporaryDirectory() as directory:
            root=Path(directory)
            (root/'collector').mkdir()
            with closing(connect(root/'collector/market.sqlite')) as db:
                for symbol in ('A','B'):
                    db.execute('INSERT INTO securities VALUES(?,?)',(symbol,json.dumps({'symbol':symbol,'board':'HOSE'})))
                for symbol,day in [('A','2026-11-13'),('B','2026-11-16'),('A','2026-11-17')]:
                    upsert(db,'bars',dict(symbol=symbol,trading_date=day,open_price=120,high_price=110,
                        low_price=90,close_price=100,total_match=100,total_match_value=10000,
                        total_foreign_buy=0,total_foreign_sell=0,total_foreign_buy_value=0,total_foreign_sell_value=0))
                db.commit()
            with patch.object(audit,'__file__',str(root/'collector/audit.py')):
                audit.main()
            report=json.loads((root/'collector/coverage-report.json').read_text(encoding='utf-8'))
            self.assertEqual(report['validation']['rows_with_issues'],3)
            self.assertEqual(report['validation']['issue_counts'],{'inconsistent_ohlc':3})
            self.assertEqual(report['internal_missing_observed_sessions'],1)
            self.assertEqual(len(report['missing_index_sessions']['VNINDEX']),3)
            self.assertTrue((root/'DATA_QUALITY.md').is_file())

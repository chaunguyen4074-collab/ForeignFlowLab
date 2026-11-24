import importlib.util
import json
import sqlite3
import sys
import tempfile
import unittest
from contextlib import closing
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch, Mock

ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT/'collector'))
spec=importlib.util.spec_from_file_location('finalize_quality',ROOT/'collector/finalize_quality.py')
finalize=importlib.util.module_from_spec(spec)
spec.loader.exec_module(finalize)
from collector.sync import connect, upsert


class FinalizeTests(unittest.TestCase):
    def test_verifies_backup_with_spaces_and_unicode_in_path(self):
        with tempfile.TemporaryDirectory(prefix='quality-dữ liệu ') as directory:
            root=Path(directory)
            (root/'collector/backups').mkdir(parents=True)
            (root/'dist').mkdir()
            database=root/'collector/market.sqlite'
            backup=root/'collector/backups/before.sqlite'
            with closing(connect(database)) as db:
                upsert(db,'bars',{'symbol':'A','trading_date':'2026-11-16','close_price':100})
                db.commit()
                with closing(sqlite3.connect(backup)) as saved: db.backup(saved)
                upsert(db,'bars',{'symbol':'A','trading_date':'2026-11-16','close_price':101})
                upsert(db,'bars',{'symbol':'A','trading_date':'2026-11-17','close_price':102})
                db.commit()
            report={'collection_status':'source_rechecked','errors':[],'successful':1,'requested':1,
                    'backup':'collector/backups/before.sqlite'}
            path=root/'collector/quality-repair-result.json'
            path.write_text(json.dumps(report),encoding='utf-8')
            with patch.object(finalize,'ROOT',root),patch.dict(sys.modules,{'audit':SimpleNamespace(main=Mock())}):
                finalize.main()
            result=json.loads(path.read_text(encoding='utf-8'))
            self.assertEqual(result['rows_added'],1)
            self.assertEqual(result['rows_updated'],1)
            self.assertEqual(result['rows_removed'],0)
            self.assertEqual(result['added_by_date'],{'2026-11-17':1})

import importlib.util
import json
import os
from pathlib import Path
import sqlite3
import sys
import tempfile
import unittest
from contextlib import closing
from unittest.mock import patch, Mock
from types import SimpleNamespace

spec=importlib.util.spec_from_file_location('collector_sync',Path(__file__).resolve().parents[1]/'collector'/'sync.py')
sync=importlib.util.module_from_spec(spec);spec.loader.exec_module(sync)

class Context:
    is_token_expired=False
    def __init__(self,*a,**kw): pass
    def __enter__(self): return self
    def __exit__(self,*a): pass
    def authenticate(self): return None

class Market:
    def get_securities_info_by_board(self,board):
        return [{'symbol':'SSI','board':board.value,'stock_type':'Stock','icb_name':'Chứng khoán'}] if board.value=='HOSE' else []
    def get_securities_summary_historical(self,symbol,from_date,to_date):
        return [{'symbol':symbol,'trading_date':day,'close_price':price,'total_match':100,'total_match_value':100000,'total_foreign_buy_value':30000,'total_foreign_sell_value':10000,'total_foreign_buy':30,'total_foreign_sell':10} for day,price in [('2026/11/12',100),('2026/11/13',101)]]
    def get_corporate_actions_historical(self,**kw): return []
    def get_index_summary_historical(self,symbol,day):
        return {'trading_date':day,'index_value':100 if day.endswith('12') else 101}

class FakeData(Context):
    market_data=Market()

class Tests(unittest.TestCase):
    def test_authentication_retries_transport_failure_but_not_invalid_credentials(self):
        import httpx
        from ssi_sdk.exceptions import AuthenticationError
        auth=SimpleNamespace(authenticate=Mock(side_effect=[httpx.ConnectError('private message'),None]))
        with patch.object(sync.time,'sleep') as sleep:
            sync.authenticate(auth)
            self.assertEqual(auth.authenticate.call_count,2)
            sleep.assert_called_once_with(5)
        auth.authenticate=Mock(side_effect=AuthenticationError(status_code=401))
        with patch.object(sync.time,'sleep') as sleep:
            with self.assertRaises(AuthenticationError): sync.authenticate(auth)
            auth.authenticate.assert_called_once()
            sleep.assert_not_called()

    def test_failure_diagnostics_do_not_include_secret_error_text(self):
        error=RuntimeError('private payload and credentials')
        self.assertEqual(sync.failure_details(error),[{'type':'RuntimeError'}])

    def test_market_session_renews_before_expired_request(self):
        auth=SimpleNamespace(is_token_expired=True,authenticate=Mock())
        market=SimpleNamespace(read=Mock(return_value=['row']))
        self.assertEqual(sync.MarketSession(auth,market).read(),['row'])
        auth.authenticate.assert_called_once()

    def test_market_session_reauthenticates_once_on_401_but_not_403(self):
        from ssi_sdk.exceptions import AuthenticationError
        auth=SimpleNamespace(is_token_expired=False,authenticate=Mock())
        market=SimpleNamespace(read=Mock(side_effect=[AuthenticationError(status_code=401),['row']]))
        self.assertEqual(sync.MarketSession(auth,market).read(),['row'])
        auth.authenticate.assert_called_once()
        auth.authenticate.reset_mock()
        market.read=Mock(side_effect=AuthenticationError(status_code=403))
        with self.assertRaises(AuthenticationError): sync.MarketSession(auth,market).read()
        auth.authenticate.assert_not_called()

    def test_market_session_does_not_loop_when_renewal_is_rejected(self):
        from ssi_sdk.exceptions import AuthenticationError
        auth=SimpleNamespace(is_token_expired=False,authenticate=Mock())
        market=SimpleNamespace(read=Mock(side_effect=AuthenticationError(status_code=401)))
        with self.assertRaises(AuthenticationError): sync.MarketSession(auth,market).read()
        auth.authenticate.assert_called_once()
        self.assertEqual(market.read.call_count,2)

    def test_backfill_fills_older_dates_even_when_latest_date_is_saved(self):
        with tempfile.TemporaryDirectory() as directory:
            db=Path(directory)/'test.sqlite';out=Path(directory)/'data.json'
            with closing(sync.connect(db)) as connection:
                sync.upsert(connection,'bars',{'symbol':'SSI','trading_date':'2026-11-13','close_price':101})
                sync.upsert(connection,'bars',{'symbol':'OTHER','trading_date':'2026-11-12','close_price':100})
                connection.commit()
            argv=['sync.py','--backfill','--from','2026-11-12','--to','2026-11-13','--db',str(db),'--output',str(out)]
            with patch.dict(os.environ,{'SSI_CLIENT_ID':'test','SSI_API_KEY':'test','SSI_API_SECRET':'test'}),patch('ssi_sdk.Auth',Context),patch('ssi_sdk.Data',FakeData),patch.object(Market,'get_securities_summary_historical',autospec=True,side_effect=Market.get_securities_summary_historical) as fetch,patch.object(sync.time,'sleep'),patch.object(sys,'argv',argv):
                sync.main()
                self.assertEqual(fetch.call_count,1)
                sync.main()
                self.assertEqual(fetch.call_count,1)
            with closing(sqlite3.connect(db)) as connection:
                self.assertEqual(connection.execute("SELECT COUNT(*) FROM bars WHERE symbol='SSI'").fetchone()[0],2)

    def test_empty_checkpoint_is_resumable_but_partial_coverage_is_not_done(self):
        with closing(sync.connect(':memory:')) as connection:
            sync.upsert(connection,'bars',{'symbol':'SSI','trading_date':'2026-11-13','close_price':101})
            self.assertFalse(sync.price_window_done(connection,'SSI','2026-11-12','2026-11-13',{'2026-11-12','2026-11-13'}))
            connection.execute("INSERT INTO price_windows VALUES('EMPTY','2026-11-12','2026-11-13',0)")
            self.assertTrue(sync.price_window_done(connection,'EMPTY','2026-11-12','2026-11-13',set()))
            self.assertFalse(sync.price_window_done(connection,'EMPTY','2026-11-12','2026-11-13',set(),retry_empty=True))

    def test_skip_prices_updates_actions_and_indices_without_fetching_stocks(self):
        with tempfile.TemporaryDirectory() as directory:
            db=Path(directory)/'test.sqlite';out=Path(directory)/'data.json'
            with closing(sync.connect(db)) as connection:
                sync.upsert(connection,'bars',{'symbol':'SSI','trading_date':'2026-11-13','close_price':101})
                connection.commit()
            argv=['sync.py','--skip-prices','--from','2026-11-13','--to','2026-11-13','--db',str(db),'--output',str(out)]
            with patch.dict(os.environ,{'SSI_CLIENT_ID':'test','SSI_API_KEY':'test','SSI_API_SECRET':'test'}),patch('ssi_sdk.Auth',Context),patch('ssi_sdk.Data',FakeData),patch.object(Market,'get_securities_info_by_board',side_effect=AssertionError('Unexpected stock fetch')),patch.object(Market,'get_securities_summary_historical',side_effect=AssertionError('Unexpected price fetch')),patch.object(sync.time,'sleep'),patch.object(sys,'argv',argv):
                sync.main()
            data=json.loads(out.read_text(encoding='utf-8'))
            self.assertEqual(len(data['rows']),1)
            self.assertTrue(data['rows'][0]['actions_checked'])
            self.assertEqual(len(data['indices']),3)
            self.assertTrue(data['meta']['run']['prices_skipped'])
            self.assertEqual(data['meta']['run']['errors'],[])

    def test_export_only_requires_no_credentials_or_api(self):
        with tempfile.TemporaryDirectory() as directory:
            db=Path(directory)/'test.sqlite';out=Path(directory)/'data.json'
            with closing(sync.connect(db)) as connection:
                sync.upsert(connection,'bars',{'symbol':'SSI','trading_date':'2026-11-13','close_price':101})
                connection.commit()
            argv=['sync.py','--export-only','--db',str(db),'--output',str(out)]
            with patch.dict(os.environ,{},clear=True),patch('dotenv.load_dotenv'),patch('ssi_sdk.Auth',side_effect=AssertionError('Unexpected API access')),patch.object(sys,'argv',argv):
                sync.main()
            data=json.loads(out.read_text(encoding='utf-8'))
            self.assertEqual(len(data['rows']),1)
            self.assertFalse(data['rows'][0]['actions_checked'])
            self.assertEqual(data['meta']['run']['collection_status'],'unknown')

    def test_windows_cover_every_day_without_overlap(self):
        from datetime import date
        windows=list(sync.chunks(date(2026,1,1),date(2026,1,12),5))
        self.assertEqual([(str(a),str(b)) for a,b in windows],[('2026-01-01','2026-01-05'),('2026-01-06','2026-01-10'),('2026-01-11','2026-01-12')])

    def test_mocked_sdk_collection_is_idempotent_and_exports_quality_flags(self):
        with tempfile.TemporaryDirectory() as directory:
            db=Path(directory)/'test.sqlite';out=Path(directory)/'data.json'
            argv=['sync.py','--from','2026-11-12','--to','2026-11-13','--db',str(db),'--output',str(out)]
            with patch.dict(os.environ,{'SSI_CLIENT_ID':'test','SSI_API_KEY':'test','SSI_API_SECRET':'test'}),patch('ssi_sdk.Auth',Context),patch('ssi_sdk.Data',FakeData),patch.object(sync.time,'sleep'),patch.object(sys,'argv',argv):
                sync.main();sync.main()
            data=json.loads(out.read_text())
            self.assertEqual(len(data['rows']),2)
            self.assertEqual(len(data['indices']),6)
            self.assertTrue(all(r['actions_checked'] for r in data['rows']))
            self.assertFalse(data['meta']['flow_scope_verified'])
            self.assertEqual(data['meta']['run']['errors'],[])
            self.assertAlmostEqual(data['indices'][-1]['return'],.01)
            self.assertNotIn('api_secret',out.read_text())
            with closing(sqlite3.connect(db)) as connection:
                self.assertEqual(connection.execute('SELECT COUNT(*) FROM bars').fetchone()[0],2)

if __name__=='__main__': unittest.main()

import importlib.util
import json
from datetime import datetime
from pathlib import Path
from types import SimpleNamespace
import unittest
import tempfile
import threading
import urllib.request
from functools import partial
from http.server import ThreadingHTTPServer
from unittest.mock import patch, Mock, MagicMock

from ssi_sdk.models.streaming import TradeMessage, ForeignRoomMessage, QuoteMessage

spec = importlib.util.spec_from_file_location('live',Path(__file__).resolve().parents[1]/'collector'/'live.py')
live = importlib.util.module_from_spec(spec)
spec.loader.exec_module(live)


class LiveTests(unittest.TestCase):
    def setUp(self):
        self.store = live.LiveStore([{'symbol':'FPT','board':'HOSE'}])

    def test_snapshot_universe_allows_starting_without_sqlite(self):
        with tempfile.TemporaryDirectory() as directory:
            root=Path(directory)
            snapshot=root/'data.json'
            snapshot.write_text(json.dumps({'securities':[{'symbol':'FPT','board':'HOSE'}]}),encoding='utf-8')
            database=root/'missing.sqlite'
            self.assertEqual(live.load_securities(database,snapshot),[{'symbol':'FPT','board':'HOSE'}])
            self.assertFalse(database.exists())

    def test_incomplete_sqlite_does_not_prevent_viewing_saved_snapshot(self):
        import sqlite3
        with tempfile.TemporaryDirectory() as directory:
            root=Path(directory);database=root/'market.sqlite';snapshot=root/'data.json'
            sqlite3.connect(database).close()
            snapshot.write_text(json.dumps({'securities':[{'symbol':'FPT'}]}),encoding='utf-8')
            self.assertEqual(live.load_securities(database,snapshot),[{'symbol':'FPT'}])

    def test_lazy_stream_starts_only_once_when_live_is_requested(self):
        with patch.object(live.threading,'Thread') as thread:
            start=live.make_stream_starter(self.store,Mock())
            thread.assert_not_called()
            start();start()
            thread.assert_called_once()
            thread.return_value.start.assert_called_once()

    def test_react_entry_and_data_routes_use_separate_roots(self):
        handler = live.LiveHandler.__new__(live.LiveHandler)
        handler.directory = str(live.ROOT / 'dist')
        frontend = live.ROOT / 'UX/foreign-flow-lab/build'
        for route in ('/', '/index.html', '/react/index.html'):
            with self.subTest(route=route):
                self.assertEqual(Path(handler.translate_path(route)), frontend / 'index.html')
        self.assertEqual(Path(handler.translate_path('/react/assets/app.js')), frontend / 'assets/app.js')
        for route in ('/data.json', '/research/manifest.json', '/live.html'):
            with self.subTest(route=route):
                self.assertEqual(Path(handler.translate_path(route)), live.ROOT / 'dist' / route[1:])

    def test_live_api_serves_static_page_and_only_allows_known_local_origin(self):
        handler=partial(live.LiveHandler,directory=str(Path(__file__).resolve().parents[1]/'dist'))
        server=ThreadingHTTPServer(('127.0.0.1',0),handler)
        server.store=self.store
        server.ensure_streaming=Mock()
        worker=threading.Thread(target=server.serve_forever,daemon=True);worker.start()
        url=f'http://127.0.0.1:{server.server_port}'
        try:
            with urllib.request.urlopen(url+'/live.html') as response:
                self.assertIn('live-setup',response.read().decode('utf-8'))
            server.ensure_streaming.assert_not_called()
            for origin,allowed in [('http://127.0.0.1:3000',True),('https://example.com',False)]:
                request=urllib.request.Request(url+'/api/live',headers={'Origin':origin})
                with urllib.request.urlopen(request) as response:
                    self.assertEqual(response.headers.get('Access-Control-Allow-Origin'),origin if allowed else None)
                    self.assertEqual(json.load(response)['rows'],[])
            self.assertEqual(server.ensure_streaming.call_count,2)
        finally:
            server.shutdown();server.server_close();worker.join()

    def test_live_releases_account_for_both_daily_update_times(self):
        for hour in (18,20):
            current=datetime(2026,11,17,hour,30,tzinfo=live.VN)
            self.assertFalse(live.live_connection_window(current))
        self.assertTrue(live.live_connection_window(datetime(2026,11,17,9,0,tzinfo=live.VN)))
        self.assertFalse(live.live_connection_window(datetime(2026,11,21,9,0,tzinfo=live.VN)))

    def test_market_holidays_show_closed_and_skip_the_connection_window(self):
        store = live.LiveStore([])
        for day, expected in [(24, False), (25, True), (28, False)]:
            current = datetime(2026, 11, day, 9, 30, tzinfo=live.VN)
            with self.subTest(day=day), patch.object(live, 'now', return_value=current):
                self.assertEqual(store.snapshot()['typical_trading_hours'], expected)
                self.assertEqual(live.live_connection_window(current), expected)

    def test_outside_hours_neither_authenticates_nor_holds_session_lock(self):
        stop=SimpleNamespace(is_set=Mock(side_effect=[False,True]),wait=Mock())
        with patch.object(live,'now',return_value=datetime(2026,11,17,18,30,tzinfo=live.VN)),\
             patch.dict('os.environ',{'SSI_API_KEY':'test','SSI_API_SECRET':'test'}),\
             patch('ssi_sdk.Auth') as auth,patch.object(live,'session_lock') as lock:
            live.stream_worker(self.store,stop)
            auth.assert_not_called()
            lock.assert_not_called()
            self.assertEqual(self.store.snapshot()['state'],'waiting')

    def test_busy_account_is_waited_for_instead_of_ending_stream_worker(self):
        stop=SimpleNamespace(is_set=Mock(side_effect=[False,True]),wait=Mock())
        context=MagicMock();context.__enter__.side_effect=SystemExit('busy')
        with patch.object(live,'now',return_value=datetime(2026,11,17,9,0,tzinfo=live.VN)),\
             patch.dict('os.environ',{'SSI_API_KEY':'test','SSI_API_SECRET':'test'}),\
             patch('ssi_sdk.Auth') as auth,patch.object(live,'session_lock',return_value=context):
            live.stream_worker(self.store,stop)
            auth.assert_not_called()
            self.assertEqual(self.store.snapshot()['state'],'waiting_session')

    def test_live_subscribes_to_all_foreign_room_updates(self):
        stop = SimpleNamespace(is_set=Mock(side_effect=[False, True]), wait=Mock(return_value=True))
        with patch.object(live, 'now', return_value=datetime(2026, 11, 17, 9, 0, tzinfo=live.VN)), \
             patch.dict('os.environ', {'SSI_API_KEY': 'test', 'SSI_API_SECRET': 'test'}), \
             patch('ssi_sdk.Auth'), patch('ssi_sdk.Stream') as stream, \
             patch.object(live, 'session_lock'):
            live.stream_worker(self.store, stop)
            service = stream.return_value.__enter__.return_value.streaming
            service.subscribe_foreign_room.assert_called_once_with(['*'], self.store.acknowledge)
            service.subscribe_quotes.assert_called_once_with(['*'], self.store.acknowledge)

    def test_live_activity_tape_and_book_use_independent_ssi_messages(self):
        store = live.LiveStore([{'symbol': symbol, 'board': 'HOSE'} for symbol in ('FPT', 'SSI')])
        timestamp = '2026/11/20 09:05:00'
        first = TradeMessage(symbol='FPT', trading_time=timestamp, price=45000, quantity=200, total_volume=300, side='B')
        store.receive(first)
        store.receive(first)
        store.receive(TradeMessage(symbol='SSI', trading_time=timestamp, price=19000, quantity=400, total_volume=500))
        store.receive(QuoteMessage(symbol='FPT', trading_time=timestamp, bid_prices=[44950], bid_volumes=[300],
                                  ask_prices=[45000, 0], ask_volumes=[100, 0]))
        data = store.snapshot('FPT')
        self.assertEqual([row['symbol'] for row in data['active']], ['SSI', 'FPT'])
        self.assertEqual([row['symbol'] for row in store.snapshot()['trades']], ['SSI', 'FPT'])
        self.assertEqual([(row['quantity'], row['side']) for row in data['trades']], [(200, 'B')])
        self.assertEqual(data['book']['bids'], [(44950, 300)])
        self.assertEqual(data['book']['asks'], [(45000, 100)])
        self.assertNotIn('_book', data['rows'][0])
        store.receive(TradeMessage(symbol='SSI', trading_time='2026/11/23 09:05:00', price=19500,
                                   quantity=100, total_volume=100))
        self.assertEqual([row['symbol'] for row in store.snapshot()['active']], ['SSI'])
        self.assertEqual(store.snapshot('FPT')['trades'], [])
        self.assertIsNone(store.snapshot('FPT')['book'])

    def test_no_historical_rows_are_fabricated_before_stream_data(self):
        data = self.store.snapshot()
        self.assertEqual(data['rows'],[])
        self.assertEqual(data['events'],0)
        self.assertEqual(data['universe'],1)

    def test_foreign_values_replace_instead_of_accumulating_and_remain_separate(self):
        message = ForeignRoomMessage(symbol='FPT',trading_time='2026-11-16T09:05:00+07:00',buy_value=500,sell_value=200)
        self.store.receive(message)
        self.store.receive(message)
        row = self.store.snapshot()['rows'][0]
        self.assertEqual(row['net_value'],300)
        self.assertNotIn('price',row)
        self.assertNotIn('trade_received_at',row)

    def test_absent_foreign_amounts_are_not_fabricated_as_zero(self):
        self.store.receive(ForeignRoomMessage(symbol='FPT',current_room=100))
        self.assertIsNone(self.store.snapshot()['rows'][0]['net_value'])

    def test_unknown_symbols_and_out_of_order_ticks_are_ignored(self):
        self.store.receive(TradeMessage(symbol='UNKNOWN',price=1))
        self.store.receive(TradeMessage(symbol='FPT',price=100,trading_time='2026-11-16T09:05:00+07:00'))
        self.store.receive(TradeMessage(symbol='FPT',price=90,trading_time='2026-11-16T09:04:00+07:00'))
        data=self.store.snapshot()
        self.assertEqual(len(data['rows']),1)
        self.assertEqual(data['rows'][0]['price'],100)

    def test_next_session_clears_previous_session_foreign_values(self):
        self.store.receive(ForeignRoomMessage(symbol='FPT',buy_value=5,trading_time='2026-11-16T14:00:00+07:00'))
        self.store.receive(TradeMessage(symbol='FPT',price=100,trading_time='2026-11-17T09:00:00+07:00'))
        self.assertNotIn('net_value',self.store.snapshot()['rows'][0])

    def test_connection_errors_expose_only_type_and_no_sdk_payload(self):
        self.store.connection(SimpleNamespace(state='failed',error=RuntimeError('private server details')))
        data=self.store.snapshot()
        self.assertEqual(data['error_type'],'RuntimeError')
        self.assertNotIn('private server details',json.dumps(data))

    def test_time_only_and_millisecond_events(self):
        received=datetime(2026,11,16,9,0,tzinfo=live.VN)
        self.assertEqual(live.event_time('09:05:00',received).hour,9)
        self.assertEqual(live.event_time(received.timestamp()*1000,received),received)


if __name__=='__main__': unittest.main()

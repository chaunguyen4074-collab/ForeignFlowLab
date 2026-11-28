"""Local read-only SSI streaming dashboard. Never writes intraday ticks to daily history."""
import argparse
import json
import math
import sqlite3
import threading
from collections import deque
from contextlib import closing
from datetime import datetime
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, urlsplit
from zoneinfo import ZoneInfo
try:
    from session_lock import session_lock
    from trading_calendar import is_trading_day
except ModuleNotFoundError:
    from collector.session_lock import session_lock
    from collector.trading_calendar import is_trading_day

ROOT = Path(__file__).resolve().parents[1]
VN = ZoneInfo('Asia/Ho_Chi_Minh')
TRADE_LIMIT = 30


def now():
    return datetime.now(VN)


def number(value):
    return value if isinstance(value, (int, float)) and not isinstance(value, bool) and math.isfinite(value) else None


def event_time(value, received):
    """Compare known event timestamps; time-only values have an inferred date."""
    try:
        if isinstance(value, (int, float)) or str(value).isdigit() and len(str(value)) >= 10:
            stamp = float(value)
            return datetime.fromtimestamp(stamp / 1000 if stamp > 10**11 else stamp, VN)
        text = str(value).replace('/', '-').replace('Z', '+00:00')
        if len(text) <= 15 and ':' in text:
            text = received.date().isoformat() + 'T' + text
        parsed = datetime.fromisoformat(text)
        return parsed.replace(tzinfo=VN) if parsed.tzinfo is None else parsed.astimezone(VN)
    except (ValueError, TypeError, OverflowError, OSError):
        return None


def quote_levels(prices, volumes):
    levels = [(number(price), number(volume)) for price, volume in zip(prices, volumes)]
    return [(price, volume) for price, volume in levels if price and volume and price > 0 and volume > 0][:5]


class LiveStore:
    def __init__(self, securities):
        self.securities = {s['symbol']:s for s in securities}
        self.lock = threading.Lock()
        self.rows = {}
        self.session_day = None
        self.trades = deque(maxlen=TRADE_LIMIT)
        self.state = 'starting'
        self.error_type = None
        self.last_event = None
        self.events = 0
        self.acks = 0
        self.rejected = 0

    def connection(self, event):
        with self.lock:
            self.state = str(event.state)
            self.error_type = type(event.error).__name__ if event.error else None

    def acknowledge(self, payload):
        # Keep only counters; never send server responses or authentication data to the browser.
        with self.lock:
            self.acks += 1
            status = str(payload.get('status', '')).lower()
            if status and status not in ('ok', 'success', '200', '0'):
                self.rejected += 1

    def receive(self, message):
        from ssi_sdk.models.streaming import TradeMessage, ForeignRoomMessage, MarketDataMessage, QuoteMessage
        channels = {TradeMessage: 'trade', ForeignRoomMessage: 'room', MarketDataMessage: 'master', QuoteMessage: 'quote'}
        channel = channels.get(type(message))
        if channel is None:
            return
        symbol = message.symbol
        if symbol not in self.securities:
            return
        received = now()
        source_time = event_time(message.trading_time, received)
        received_at = received.isoformat()
        session_day = source_time.date() if source_time else received.date()
        with self.lock:
            if self.session_day is None or session_day > self.session_day:
                self.session_day = session_day
                self.trades.clear()
            elif session_day < self.session_day:
                return
            row = self.rows.setdefault(symbol, {'symbol':symbol, 'board':self.securities[symbol].get('board'),
                                              'name':self.securities[symbol].get('symbol_name_vi', symbol)})
            previous = row.get('_' + channel + '_clock')
            if source_time and previous and source_time < previous:
                return
            if row.get('_day') not in (None, session_day):
                row = {key: row[key] for key in ('symbol', 'board', 'name')}
                self.rows[symbol] = row
            row['_day'] = session_day
            if source_time:
                row['_' + channel + '_clock'] = source_time
            row[channel + '_received_at'] = received_at
            row[channel + '_source_time'] = str(message.trading_time)
            if channel == 'trade':
                price = number(message.price)
                row['price'] = price if price is not None and price > 0 else None
                row['total_volume'] = number(message.total_volume)
                row['_trade_day'] = session_day
                quantity = number(message.quantity)
                side = message.side if message.side in ('B', 'S') else None
                tick = (source_time, row['price'], quantity, row['total_volume'], side)
                if row['price'] and quantity and quantity > 0 and tick != row.get('_last_trade'):
                    trade = {'symbol': symbol, 'price': price, 'quantity': quantity, 'side': side,
                             'traded_at': source_time.isoformat() if source_time else None,
                             'received_at': received_at, 'id': self.events + 1}
                    row.setdefault('_trades', deque(maxlen=TRADE_LIMIT)).appendleft(trade)
                    self.trades.appendleft(trade)
                    row['_last_trade'] = tick
            elif channel == 'quote':
                row['_book'] = {'symbol': symbol, 'received_at': received_at,
                                'bids': quote_levels(message.bid_prices, message.bid_volumes),
                                'asks': quote_levels(message.ask_prices, message.ask_volumes)}
                row['_quote_day'] = session_day
            elif channel == 'master':
                row['reference'] = number(message.ref_price)
            else:
                row['remaining_room'] = number(message.current_room)
                # SDK maps absent room amounts to zero. All-zero amounts are unconfirmed,
                # so do not fabricate zero foreign flow from a room-only payload.
                values = [number(getattr(message, k)) for k in ('buy_quantity','sell_quantity','buy_value','sell_value')]
                confirmed = any(v is not None and v != 0 for v in values)
                row['buy_value'] = number(message.buy_value) if confirmed else None
                row['sell_value'] = number(message.sell_value) if confirmed else None
                row['net_value'] = row['buy_value']-row['sell_value'] if row['buy_value'] is not None and row['sell_value'] is not None else None
            self.events += 1
            self.last_event = received_at

    def snapshot(self, symbol=None):
        current = now()
        minutes = current.hour * 60 + current.minute
        typical_hours = is_trading_day(current.date()) and (540 <= minutes <= 690 or 780 <= minutes <= 900)
        with self.lock:
            rows = [{k:v for k,v in row.items() if not k.startswith('_')} for row in self.rows.values()]
            active = sorted((row for row in self.rows.values() if row.get('_trade_day') == self.session_day
                             and (row.get('total_volume') or 0) > 0),
                            key=lambda row: (-row['total_volume'], row['symbol']))[:10]
            selected = self.rows.get(symbol or (active[0]['symbol'] if active else None), {})
            trades = self.trades
            if symbol:
                trades = selected.get('_trades', ()) if selected.get('_trade_day') == self.session_day else ()
            return {'source':'SSI WebSocket market data', 'server_time':current.isoformat(),
                    'state':self.state, 'error_type':self.error_type, 'last_event_at':self.last_event,
                    'events':self.events, 'acknowledgements':self.acks, 'rejected_subscriptions':self.rejected,
                    'typical_trading_hours':typical_hours, 'universe':len(self.securities),
                    'rows':sorted(rows, key=lambda r:r['symbol']),
                    'active': [{key: row[key] for key in ('symbol', 'board', 'price', 'total_volume')} for row in active],
                    'trades': list(trades), 'trade_symbol': symbol,
                    'book': selected.get('_book') if selected.get('_quote_day') == self.session_day else None}


def live_connection_window(current):
    # Includes a pre-open/post-close buffer, but yields SSI before evening jobs.
    return is_trading_day(current.date()) and 525 <= current.hour*60+current.minute < 915


def stream_worker(store, stop):
    import os
    try:
        from dotenv import load_dotenv
        from ssi_sdk import Auth, Stream, Config
        from ssi_sdk.enums import Board
    except ImportError:
        with store.lock:
            store.state, store.error_type = 'failed', 'MissingDependencies'
        return
    load_dotenv(ROOT / '.env')
    missing = [k for k in ('SSI_API_KEY','SSI_API_SECRET') if not os.getenv(k)]
    if missing:
        with store.lock:
            store.state, store.error_type = 'failed', 'MissingCredentials'
        return
    config = Config(client_id=os.getenv('SSI_CLIENT_ID', ''), api_key=os.environ['SSI_API_KEY'],
                    api_secret=os.environ['SSI_API_SECRET'], timeout_ms=15000, max_retries=0, log_level='CRITICAL')
    while not stop.is_set():
        if not live_connection_window(now()):
            with store.lock:
                store.state, store.error_type = 'waiting', None
            stop.wait(30)
            continue
        try:
            with session_lock(), Auth(config) as auth:
                auth.authenticate()
                with Stream(auth) as client:
                    service = client.streaming
                    service.on_data = store.receive
                    service.on_connection = store.connection
                    service.connect()
                    service.subscribe_board([Board.HOSE,Board.HNX,Board.UPCOM],store.acknowledge)
                    service.subscribe_quotes(['*'], store.acknowledge)
                    # SSI delivers foreign activity on room.*; room.<board>@* alone is silent.
                    service.subscribe_foreign_room(['*'], store.acknowledge)
                    service.subscribe_market(['HOSE','HNX','UPCOM'],store.acknowledge)
                    while not stop.wait(1):
                        if not live_connection_window(now()):
                            break
                        if service.last_error:
                            raise RuntimeError('Streaming connection ended')
                        if auth.is_token_expired:
                            break  # A fresh no-OTP data session; subscriptions are re-established.
        except SystemExit:
            with store.lock:
                store.state, store.error_type = 'waiting_session', 'SessionBusy'
            stop.wait(30)
        except Exception as exc:
            with store.lock:
                store.state, store.error_type = 'failed', type(exc).__name__
            print('Streaming disconnected: ' + type(exc).__name__ + '; retrying in 30 seconds.', flush=True)
            stop.wait(30)


class LiveHandler(SimpleHTTPRequestHandler):
    def translate_path(self, path):
        resolved = Path(super().translate_path(path))
        relative = resolved.relative_to(self.directory)
        frontend = ROOT / 'UX/foreign-flow-lab/build'
        if relative in (Path('.'), Path('index.html')):
            return str(frontend / 'index.html')
        if relative.parts and relative.parts[0] == 'react':
            return str(frontend.joinpath(*relative.parts[1:]))
        return str(resolved)

    def do_GET(self):
        request = urlsplit(self.path)
        if request.path == '/api/live':
            starter=getattr(self.server,'ensure_streaming',None)
            if starter: starter()
            symbol = parse_qs(request.query).get('symbol', [None])[0]
            body = json.dumps(self.server.store.snapshot(symbol),ensure_ascii=False,allow_nan=False).encode('utf-8')
            self.send_response(200)
            self.send_header('Content-Type','application/json; charset=utf-8')
            self.send_header('Cache-Control','no-store')
            origin=self.headers.get('Origin','')
            if origin in ('http://127.0.0.1:3000','http://localhost:3000','http://[::1]:3000'):
                self.send_header('Access-Control-Allow-Origin',origin)
                self.send_header('Vary','Origin')
            self.send_header('Content-Length',str(len(body)))
            self.end_headers()
            self.wfile.write(body)
        else:
            super().do_GET()

    def end_headers(self):
        path = urlsplit(self.path).path
        if path in ('/', '/index.html', '/react', '/react/', '/react/index.html', '/data.json') or path.startswith('/research/manifest'):
            self.send_header('Cache-Control', 'no-cache')
        self.send_header('X-Content-Type-Options','nosniff')
        super().end_headers()

    def log_message(self, *_):
        pass


def make_stream_starter(store,stop):
    lock=threading.Lock()
    started=False
    def start():
        nonlocal started
        with lock:
            if not started:
                threading.Thread(target=stream_worker,args=(store,stop),daemon=True).start()
                started=True
    return start


def load_securities(database, snapshot):
    if database.is_file():
        try:
            with closing(sqlite3.connect(database.as_uri()+'?mode=ro',uri=True)) as db:
                securities=[json.loads(r[0]) for r in db.execute('SELECT payload FROM securities')]
                if securities:return securities
        except (sqlite3.Error,ValueError) as exc:
            print('Saved universe unavailable; using snapshot: '+type(exc).__name__,flush=True)
    if snapshot.is_file():
        return json.loads(snapshot.read_text(encoding='utf-8')).get('securities',[])
    return []


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--port',type=int,default=3001)
    parser.add_argument('--offline',action='store_true',help='Serve UI without connecting to SSI, for local checks')
    parser.add_argument('--lazy-stream',action='store_true',help='Start the stream only when the live page requests data')
    args = parser.parse_args()
    database = ROOT / 'collector' / 'market.sqlite'
    securities = load_securities(database,ROOT/'dist/data.json')
    store = LiveStore(securities)
    server = ThreadingHTTPServer(('127.0.0.1',args.port),partial(LiveHandler,directory=str(ROOT/'dist')))
    server.store = store
    stop = threading.Event()
    if not args.offline:
        server.ensure_streaming=make_stream_starter(store,stop)
        if not args.lazy_stream: server.ensure_streaming()
    else:
        store.state = 'offline'
    print(f'Live dashboard: http://127.0.0.1:{args.port}/live.html',flush=True)
    print(f'React dashboard: http://127.0.0.1:{args.port}/',flush=True)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        stop.set()
        server.server_close()


if __name__ == '__main__':
    main()

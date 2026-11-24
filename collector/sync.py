"""Read-only SSI collection. No trading methods are used. Run from project root."""
import argparse
import json
import os
import sqlite3
import time
from dataclasses import asdict, is_dataclass
from datetime import date, datetime, timedelta
from enum import Enum
from functools import wraps
from pathlib import Path
from zoneinfo import ZoneInfo
try:
    from quality import bar_issues
except ModuleNotFoundError:
    from collector.quality import bar_issues

ROOT = Path(__file__).resolve().parents[1]


def failure_details(exc):
    """Safe diagnostics without exception text, URLs, payloads or credentials."""
    details = []
    seen = set()
    while exc is not None and id(exc) not in seen:
        seen.add(id(exc))
        item = {'type': type(exc).__name__}
        for key in ('status_code', 'errno', 'winerror'):
            value = getattr(exc, key, None)
            if isinstance(value, int): item[key] = value
        details.append(item)
        exc = exc.__cause__ or exc.__context__
    return details


def write_result(path, run):
    if not path: return
    path = Path(path)
    tmp = path.with_suffix('.tmp')
    tmp.write_text(json.dumps(run,ensure_ascii=False),encoding='utf-8')
    tmp.replace(path)


def authenticate(auth):
    """Retry transient no-OTP data login failures, never invalid credentials."""
    import httpx
    for attempt in range(3):
        try:
            return auth.authenticate()
        except Exception as exc:
            status = getattr(exc,'status_code',None)
            transient = isinstance(exc,(httpx.TransportError,TimeoutError,ConnectionError)) or status == 429 or isinstance(status,int) and status >= 500
            print('Authentication failed: '+json.dumps(failure_details(exc)),flush=True)
            if not transient or attempt == 2:
                raise
            time.sleep(5 * 2**attempt)

class MarketSession:
    """Renew the no-OTP market-data session during long collections."""
    def __init__(self, auth, market):
        self.auth, self.market = auth, market

    def __getattr__(self, name):
        fn = getattr(self.market, name)
        @wraps(fn)
        def request(*args, **kwargs):
            from ssi_sdk.exceptions import AuthenticationError
            if self.auth.is_token_expired:
                print('Renewing market-data authentication.', flush=True)
                authenticate(self.auth)
            try:
                return fn(*args, **kwargs)
            except AuthenticationError as exc:
                # Retry one rejected session, never treat a permissions failure as expiry.
                if exc.status_code != 401:
                    raise
                print('Market-data session rejected (HTTP 401); authenticating once.', flush=True)
                authenticate(self.auth)
                return fn(*args, **kwargs)
        return request

def clean(value):
    if isinstance(value, Enum): return value.value
    if is_dataclass(value): return clean(asdict(value))
    if isinstance(value, dict): return {k: clean(v) for k, v in value.items()}
    if isinstance(value, (list, tuple)): return [clean(v) for v in value]
    return value

def iso(value):
    return str(value).replace('/', '-')[:10]

def chunks(start, end, days):
    while start <= end:
        stop = min(end, start + timedelta(days=days-1))
        yield start, stop
        start = stop + timedelta(days=1)

def call(fn, *args, **kwargs):
    for attempt in range(3):
        try:
            result = fn(*args, **kwargs)
            time.sleep(.4)
            return result
        except Exception as exc:
            print(f'  {fn.__name__}: {type(exc).__name__} (attempt {attempt+1}/3)', flush=True)
            if attempt == 2: raise
            time.sleep(2 ** (attempt+1))

def connect(path):
    db = sqlite3.connect(path)
    db.executescript('''
    CREATE TABLE IF NOT EXISTS securities(symbol TEXT PRIMARY KEY, payload TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS bars(symbol TEXT, day TEXT, payload TEXT NOT NULL, PRIMARY KEY(symbol,day));
    CREATE TABLE IF NOT EXISTS indices(symbol TEXT, day TEXT, payload TEXT NOT NULL, PRIMARY KEY(symbol,day));
    CREATE TABLE IF NOT EXISTS events(symbol TEXT, day TEXT, title TEXT, payload TEXT NOT NULL, PRIMARY KEY(symbol,day,title));
    CREATE TABLE IF NOT EXISTS action_checks(day TEXT PRIMARY KEY);
    CREATE TABLE IF NOT EXISTS price_windows(symbol TEXT, start TEXT, end TEXT, rows INTEGER NOT NULL, PRIMARY KEY(symbol,start,end));
    ''')
    return db

def price_window_done(db, symbol, start, end, sessions, retry_empty=False):
    checkpoint = db.execute('SELECT rows FROM price_windows WHERE symbol=? AND start=? AND end=?',
                            (symbol, start, end)).fetchone()
    if checkpoint and (not retry_empty or checkpoint[0] > 0):
        return True
    expected = {d for d in sessions if start <= d <= end}
    stored = {r[0] for r in db.execute('SELECT day FROM bars WHERE symbol=? AND day>=? AND day<=?',
                                      (symbol, start, end))}
    return bool(expected) and expected.issubset(stored)

def upsert(db, table, row):
    symbol, day = row['symbol'], iso(row['trading_date'])
    row['trading_date'] = day
    db.execute(f'INSERT OR REPLACE INTO {table} VALUES(?,?,?)', (symbol, day, json.dumps(row, ensure_ascii=False)))

def export(db, output, run, scope_verified):
    securities = [json.loads(x[0]) for x in db.execute('SELECT payload FROM securities ORDER BY symbol')]
    rows = [json.loads(x[0]) for x in db.execute('SELECT payload FROM bars ORDER BY day,symbol')]
    checked = {x[0] for x in db.execute('SELECT day FROM action_checks')}
    events = [json.loads(x[0]) for x in db.execute('SELECT payload FROM events')]
    event_keys = {(e['symbol'], iso(e['exright_date'])) for e in events}
    for r in rows:
        r['actions_checked'] = r['trading_date'] in checked
        r['corporate_event'] = (r['symbol'],r['trading_date']) in event_keys
        issues = bar_issues(r)
        if issues:
            r['data_quality_issues'] = issues
    indices = [json.loads(x[0]) for x in db.execute('SELECT payload FROM indices ORDER BY day,symbol')]
    previous = {}
    sessions = sorted({r['trading_date'] for r in rows})
    positions = {d:i for i,d in enumerate(sessions)}
    for r in indices:
        p = previous.get(r['symbol'])
        r['return'] = r['close_price']/p['close_price']-1 if p and p['close_price']>0 and r['close_price']>0 and positions.get(r['trading_date'],-100)-positions.get(p['trading_date'],-100)==1 else None
        previous[r['symbol']] = r
    payload = {'meta': {'source':'SSI FastConnect API V3', 'mode':'ssi', 'generated_at':datetime.now(ZoneInfo('Asia/Ho_Chi_Minh')).isoformat(), 'flow_scope_verified':scope_verified, 'universe':'Current Stock universe; survivorship bias possible', 'run':run}, 'securities':securities, 'rows':rows, 'indices':indices, 'events':events}
    output.parent.mkdir(parents=True, exist_ok=True)
    tmp = output.with_suffix('.tmp')
    tmp.write_text(json.dumps(payload,ensure_ascii=False,allow_nan=False),encoding='utf-8')
    tmp.replace(output)
    return len(rows)

def main():
    from dotenv import load_dotenv
    load_dotenv(ROOT / '.env')
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--from', dest='start', help='YYYY-MM-DD; default 12 months ago')
    parser.add_argument('--to', dest='end', help='YYYY-MM-DD; default Vietnam today')
    parser.add_argument('--symbols', help='Optional comma-separated pilot list, e.g. SSI,FPT')
    parser.add_argument('--full', action='store_true', help='Refetch all history, otherwise incremental with 7-day overlap')
    parser.add_argument('--backfill', action='store_true', help='Fill historical windows, resuming successful windows instead of using the latest date')
    parser.add_argument('--retry-empty', action='store_true', help='With --backfill, query saved empty windows again')
    parser.add_argument('--export-only', action='store_true', help='Export saved SQLite data without calling SSI; mark collection status as unknown')
    parser.add_argument('--skip-prices', action='store_true', help='Only collect corporate actions and indices for saved data; do not fetch stocks')
    parser.add_argument('--verify-flow-scope', action='store_true', help='Only after confirming foreign values and total_match_value cover the same trading scope')
    parser.add_argument('--db', default=str(ROOT / 'collector' / 'market.sqlite'))
    parser.add_argument('--output', default=str(ROOT / 'dist' / 'data.json'))
    parser.add_argument('--result-file', help='Small machine-readable status for scheduled updates')
    args = parser.parse_args()
    if args.retry_empty and not args.backfill:
        parser.error('--retry-empty requires --backfill')
    if args.backfill and (args.full or args.skip_prices or args.export_only):
        parser.error('--backfill cannot be combined with --full, --skip-prices or --export-only')
    if args.skip_prices and (args.symbols or args.export_only):
        parser.error('--skip-prices cannot be combined with --symbols or --export-only')
    if args.skip_prices and not Path(args.db).is_file():
        parser.error('--skip-prices requires an existing database')
    if args.export_only:
        if not Path(args.db).is_file(): parser.error('Saved database does not exist')
        db = sqlite3.connect(args.db)
        try:
            start, end = db.execute('SELECT MIN(day), MAX(day) FROM bars').fetchone()
            run = {'start':start, 'end':end, 'requested':0, 'successful':0,
                   'empty':[], 'errors':[], 'boards_ok':[], 'actions_failed_windows':[],
                   'index_errors':[], 'export_only':True, 'collection_status':'unknown',
                   'warning':'Exported from checkpoint; previous collection may be incomplete. Error history is unavailable.'}
            count = export(db, Path(args.output), run, args.verify_flow_scope)
        finally:
            db.close()
        print(f'Exported {count} saved records. Collection completeness is UNKNOWN; inspect Data Quality.')
        return
    missing = [k for k in ('SSI_CLIENT_ID','SSI_API_KEY','SSI_API_SECRET') if not os.getenv(k)]
    if missing: parser.error('Missing environment variables: '+', '.join(missing))
    from ssi_sdk import Auth, Data, Config
    from ssi_sdk.enums import Board
    end = date.fromisoformat(args.end) if args.end else datetime.now(ZoneInfo('Asia/Ho_Chi_Minh')).date()
    start = date.fromisoformat(args.start) if args.start else end-timedelta(days=365)
    if start>end: parser.error('--from must be <= --to')
    db = connect(args.db)
    selected = {s.strip().upper() for s in args.symbols.split(',')} if args.symbols else None
    run = {'start':start.isoformat(),'end':end.isoformat(),'requested':0,'successful':0,'empty':[], 'errors':[], 'boards_ok':[], 'actions_failed_windows':[], 'index_errors':[]}
    run['backfill'] = args.backfill
    known_sessions = {r[0] for r in db.execute('SELECT DISTINCT day FROM bars')}
    if args.skip_prices:
        run.update(prices_skipped=True, collection_status='prices_not_checked',
                   warning='Only corporate actions and indices were updated. Stock coverage was not checked.')
        print('Using saved stock prices; updating corporate actions and indices only.', flush=True)
    config = Config(client_id=os.environ['SSI_CLIENT_ID'], api_key=os.environ['SSI_API_KEY'], api_secret=os.environ['SSI_API_SECRET'], timeout_ms=30000, max_retries=0, log_level='CRITICAL')
    # Disable SDK logging to avoid leaking response details or credentials.
    import logging
    logging.getLogger('ssi_sdk').setLevel(logging.CRITICAL)
    try:
      with Auth(config) as auth:
        authenticate(auth)
        with Data(auth) as client:
            market = MarketSession(auth, client.market_data)
            universe = {}
            for board in (() if args.skip_prices else (Board.HOSE, Board.HNX, Board.UPCOM)):
                try:
                    infos = call(market.get_securities_info_by_board, board)
                    for item in infos:
                        r=clean(item)
                        if str(r.get('stock_type','')).casefold()!='stock': continue
                        if selected and r['symbol'] not in selected: continue
                        universe[r['symbol']]=r
                        db.execute('INSERT OR REPLACE INTO securities VALUES(?,?)',(r['symbol'],json.dumps(r,ensure_ascii=False)))
                    run['boards_ok'].append(board.value)
                    db.commit()
                except Exception as exc:
                    run['errors'].append({'board':board.value,'type':type(exc).__name__})
            run['requested']=len(universe)
            consecutive_failures = 0
            for i, symbol in enumerate(sorted(universe),1):
                last=db.execute('SELECT MAX(day) FROM bars WHERE symbol=?',(symbol,)).fetchone()[0]
                lower=max(start,date.fromisoformat(last)-timedelta(days=7)) if last and not (args.full or args.backfill) else start
                total=0
                skipped=0
                try:
                    # Small calendar chunks ease resumption and vendor range restrictions.
                    for a,b in chunks(lower,end,30):
                        if args.backfill and price_window_done(db,symbol,a.isoformat(),b.isoformat(),known_sessions,args.retry_empty):
                            skipped+=1
                            continue
                        print(f'  Prices {i}/{len(universe)} {symbol}: {a} to {b}',flush=True)
                        bars=call(market.get_securities_summary_historical,symbol=symbol,from_date=a.strftime('%Y/%m/%d'),to_date=b.strftime('%Y/%m/%d'))
                        window_rows=0
                        for item in bars:
                            row=clean(item)
                            if row.get('symbol')!=symbol: continue
                            if a.isoformat()<=iso(row.get('trading_date',''))<=b.isoformat():
                                upsert(db,'bars',row); total+=1; window_rows+=1
                        db.execute('INSERT OR REPLACE INTO price_windows VALUES(?,?,?,?)',
                                   (symbol,a.isoformat(),b.isoformat(),window_rows))
                        db.commit()
                    run['successful']+=1
                    consecutive_failures=0
                    if not db.execute('SELECT 1 FROM bars WHERE symbol=? AND day>=? AND day<=?',(symbol,start.isoformat(),end.isoformat())).fetchone():
                        run['empty'].append(symbol)
                except Exception as exc:
                    db.rollback()
                    consecutive_failures+=1
                    run['errors'].append({'symbol':symbol,'type':type(exc).__name__})
                print(f'{i}/{len(universe)} {symbol}: {total} rows; {skipped} saved windows skipped',flush=True)
                if run['errors'] and run['errors'][-1].get('symbol') == symbol:
                    print(f'  FAILED: {run["errors"][-1]["type"]}', flush=True)
                if consecutive_failures>=5:
                    raise RuntimeError('Repeated stock failures')
                if i % (25 if args.backfill else 100) == 0:
                    run['collection_status']='in_progress'
                    export(db,Path(args.output),run,args.verify_flow_scope)
                    print(f'Checkpoint exported after {i} stocks.',flush=True)
            # Publish prices before the slower action/index checks. Missing
            # checks stay explicit in the snapshot until collection finishes.
            run['collection_status']='in_progress'
            export(db,Path(args.output),run,args.verify_flow_scope)
            # Corporate action windows are at most five calendar days.
            for a,b in chunks(start,end,5):
                needed=[a+timedelta(days=i) for i in range((b-a).days+1)]
                if not args.full and all(db.execute('SELECT 1 FROM action_checks WHERE day=?',(d.isoformat(),)).fetchone() for d in needed) and b<end-timedelta(days=7): continue
                print(f'Corporate actions: {a} to {b}', flush=True)
                try:
                    events=call(market.get_corporate_actions_historical,from_date=a.strftime('%Y/%m/%d'),to_date=b.strftime('%Y/%m/%d'),language='vn')
                    for item in events:
                        row=clean(item)
                        if not row.get('exright_date'): continue
                        db.execute('INSERT OR REPLACE INTO events VALUES(?,?,?,?)',(row['symbol'],iso(row['exright_date']),row.get('event_title',''),json.dumps(row,ensure_ascii=False)))
                    for d in needed: db.execute('INSERT OR IGNORE INTO action_checks VALUES(?)',(d.isoformat(),))
                    db.commit()
                except Exception as exc: run['actions_failed_windows'].append({'from':a.isoformat(),'to':b.isoformat(),'type':type(exc).__name__})
            # Official index summary, one trading date per call. This avoids
            # assuming stock OHLC endpoints support index symbols.
            sessions = [x[0] for x in db.execute('SELECT DISTINCT day FROM bars WHERE day>=? AND day<=? ORDER BY day',(start.isoformat(),end.isoformat()))]
            for symbol in ('VNINDEX','HNXINDEX','UPCOMINDEX'):
                for day in sessions:
                    stored=db.execute('SELECT 1 FROM indices WHERE symbol=? AND day=?',(symbol,day)).fetchone()
                    if stored and not args.full and day<(end-timedelta(days=7)).isoformat(): continue
                    print(f'Index: {symbol} {day}', flush=True)
                    try:
                        item=call(market.get_index_summary_historical,symbol,day.replace('-','/'))
                        if item is None:
                            run['index_errors'].append({'symbol':symbol,'day':day,'type':'EmptyResponse'})
                            continue
                        raw=clean(item)
                        row={'symbol':symbol,'trading_date':iso(raw['trading_date']),'close_price':raw['index_value']}
                        upsert(db,'indices',row)
                        db.commit()
                    except Exception as exc: run['index_errors'].append({'symbol':symbol,'day':day,'type':type(exc).__name__})
    except (Exception, KeyboardInterrupt) as exc:
        db.rollback()
        run['collection_status']='interrupted' if isinstance(exc,KeyboardInterrupt) else 'failed'
        run['failure_type']=type(exc).__name__
        run['failure_details']=failure_details(exc)
        write_result(args.result_file,run)
        export(db,Path(args.output),run,args.verify_flow_scope)
        db.close()
        print('Collection stopped: '+type(exc).__name__+'. Saved records exported; rerun --backfill to resume.',flush=True)
        raise SystemExit(1) from None
    run['collection_status']='finished_with_errors' if any(run[k] for k in ('errors','actions_failed_windows','index_errors')) else 'finished'
    write_result(args.result_file,run)
    count=export(db,Path(args.output),run,args.verify_flow_scope)
    db.close()
    print(f'Exported {count} stored records. Stock errors: {len(run["errors"])}; action window errors: {len(run["actions_failed_windows"])}; index errors: {len(run["index_errors"])}. Inspect Data Quality on website.')
    if not run['requested'] and not args.skip_prices: raise SystemExit(2)
    if run['collection_status']=='finished_with_errors': raise SystemExit(1)

if __name__=='__main__':
    from session_lock import session_lock
    with session_lock():
        main()

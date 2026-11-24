"""Refresh stock histories and recheck historical gaps from SSI.

Uses one account session and a SQLite backup. Never synthesizes missing bars.
"""
import json
import logging
import os
import sqlite3
import time
from datetime import date, datetime, timedelta
from pathlib import Path
from zoneinfo import ZoneInfo

from dotenv import load_dotenv
from quality import bar_issues
from session_lock import session_lock
from sync import MarketSession, clean, chunks, connect, export, iso, upsert

ROOT = Path(__file__).resolve().parents[1]
VN = ZoneInfo('Asia/Ho_Chi_Minh')


def store_rows(db, items, universe, start, end, report):
    for item in items:
        row = clean(item)
        symbol, day = row.get('symbol'), iso(row.get('trading_date', ''))
        if symbol not in universe or not start <= day <= end:
            continue
        row['trading_date'] = day
        if any(x.startswith('invalid_') for x in bar_issues(row)):
            report['rejected_rows'] = report.get('rejected_rows',0) + 1
            continue
        old = db.execute('SELECT payload FROM bars WHERE symbol=? AND day=?', (symbol, day)).fetchone()
        if not old:
            report['rows_added'] += 1
        elif json.loads(old[0]) != row:
            report['rows_updated'] += 1
        upsert(db, 'bars', row)
    db.commit()


def main():
    from ssi_sdk import Auth, Data, Config
    from ssi_sdk.enums import Board
    load_dotenv(ROOT / '.env')
    logging.getLogger('ssi_sdk').setLevel(logging.CRITICAL)
    today = datetime.now(VN).date()
    db = connect(ROOT / 'collector/market.sqlite')
    start_text, last_text = db.execute('SELECT MIN(day),MAX(day) FROM bars').fetchone()
    backup = ROOT / 'collector/backups' / (datetime.now(VN).strftime('quality-%Y%m%d-%H%M%S') + '.sqlite')
    backup.parent.mkdir(exist_ok=True)
    with sqlite3.connect(backup) as target:
        db.backup(target)
    report = {'generated_at': datetime.now(VN).isoformat(), 'start':start_text,
              'end':today.isoformat(), 'backup':str(backup.relative_to(ROOT)),
              'rows_added':0, 'rows_updated':0, 'source_windows':[], 'errors':[],
              'requested':0, 'successful':0, 'empty':[], 'boards_ok':[],
              'actions_failed_windows':[], 'index_errors':[], 'collection_status':'in_progress'}
    config = Config(client_id=os.environ['SSI_CLIENT_ID'], api_key=os.environ['SSI_API_KEY'],
                    api_secret=os.environ['SSI_API_SECRET'], timeout_ms=30000,
                    max_retries=0, log_level='CRITICAL')
    try:
        with Auth(config) as auth:
            auth.authenticate()
            with Data(auth) as client:
                market = MarketSession(auth, client.market_data)
                for board in (Board.HOSE, Board.HNX, Board.UPCOM):
                    for item in market.get_securities_info_by_board(board):
                        row = clean(item)
                        if str(row.get('stock_type', '')).casefold() == 'stock':
                            db.execute('INSERT OR REPLACE INTO securities VALUES(?,?)',
                                       (row['symbol'], json.dumps(row, ensure_ascii=False)))
                    report['boards_ok'].append(board.value)
                db.commit()
                universe = {s[0] for s in db.execute('SELECT symbol FROM securities')}
                report['requested'] = len(universe)
                # Fetch by stock. The SSI index-summary route returns index bars,
                # not all constituent stock bars, despite the SDK method name.
                recent = date.fromisoformat(last_text) - timedelta(days=7)
                failures = 0
                for position,symbol in enumerate(sorted(universe),1):
                    try:
                        items = market.get_securities_summary_historical(symbol,start_text.replace('-','/'),today.strftime('%Y/%m/%d'))
                        before = report['rows_added']
                        store_rows(db,items,{symbol},start_text,today.isoformat(),report)
                        report['source_windows'].append({'symbol':symbol,'start':start_text,'end':str(today),
                                                         'source_rows':len(items),'added':report['rows_added']-before})
                        report['successful'] += 1
                        failures = 0
                        if not items: report['empty'].append(symbol)
                        print(f'{position}/{len(universe)} {symbol}: {len(items)} source rows, {report["rows_added"]-before} added',flush=True)
                    except Exception as exc:
                        db.rollback()
                        failures += 1
                        report['errors'].append({'symbol':symbol,'type':type(exc).__name__})
                        print(f'{symbol}: {type(exc).__name__}',flush=True)
                        if failures >= 5: raise RuntimeError('Repeated source failures') from None
                    if position % 100 == 0:
                        export(db,ROOT/'dist/data.json',report,False)
                        (ROOT/'collector/quality-repair-result.json').write_text(json.dumps(report,ensure_ascii=False,indent=2),encoding='utf-8')
                    time.sleep(.15)
                # Recheck all newly observed session dates and the recent overlap.
                for a,b in chunks(recent,today,5):
                    for item in market.get_corporate_actions_historical(a.strftime('%Y/%m/%d'),b.strftime('%Y/%m/%d'),language='vn'):
                        row=clean(item)
                        if row.get('exright_date'):
                            db.execute('INSERT OR REPLACE INTO events VALUES(?,?,?,?)',
                                       (row['symbol'],iso(row['exright_date']),row.get('event_title',''),json.dumps(row,ensure_ascii=False)))
                    for offset in range((b-a).days+1):
                        db.execute('INSERT OR IGNORE INTO action_checks VALUES(?)',((a+timedelta(days=offset)).isoformat(),))
                    db.commit()
                sessions=[r[0] for r in db.execute('SELECT DISTINCT day FROM bars WHERE day>=? ORDER BY day',(recent.isoformat(),))]
                for index in ('VNINDEX','HNXINDEX','UPCOMINDEX'):
                    for day in sessions:
                        raw=clean(market.get_index_summary_historical(index,day.replace('-','/')))
                        if not raw:
                            report['index_errors'].append({'symbol':index,'day':day,'type':'EmptyResponse'})
                            continue
                        upsert(db,'indices',{'symbol':index,'trading_date':iso(raw['trading_date']),'close_price':raw['index_value']})
                        db.commit()
                        time.sleep(.2)
                report['collection_status']='finished_with_errors' if report['errors'] else 'source_rechecked'
    except (Exception,KeyboardInterrupt) as exc:
        db.rollback()
        report['errors'].append({'type':type(exc).__name__})
        report['collection_status']='failed'
        print('Repair stopped: '+type(exc).__name__,flush=True)
    finally:
        report['finished_at']=datetime.now(VN).isoformat()
        export(db,ROOT/'dist/data.json',report,False)
        db.close()
        (ROOT/'collector/quality-repair-result.json').write_text(json.dumps(report,ensure_ascii=False,indent=2),encoding='utf-8')
        print(f'Repair: {report["rows_added"]} added; {report["rows_updated"]} updated; {len(report["errors"])} errors',flush=True)
    return bool(report['errors'])


if __name__ == '__main__':
    with session_lock():
        raise SystemExit(main())

"""Retry failed symbols, verify the backup delta, and publish the final quality report."""
import json
import logging
import os
import sqlite3
from collections import Counter
from datetime import datetime
from pathlib import Path
from zoneinfo import ZoneInfo

from dotenv import load_dotenv
from session_lock import session_lock
from sync import MarketSession, connect, export
from repair_data import store_rows

ROOT = Path(__file__).resolve().parents[1]


def main():
    from ssi_sdk import Auth, Data, Config
    result_path = ROOT / 'collector/quality-repair-result.json'
    report = json.loads(result_path.read_text(encoding='utf-8'))
    if report['collection_status'] == 'in_progress':
        raise SystemExit('Wait for repair_data.py to finish before finalizing.')
    db = sqlite3.connect((ROOT/'collector/market.sqlite').as_uri()+'?mode=rw',uri=True,timeout=30)
    # A reader may have temporarily blocked a SQLite commit. Retry only failed symbols.
    failures = report['errors']
    if failures:
        load_dotenv(ROOT / '.env')
        logging.getLogger('ssi_sdk').setLevel(logging.CRITICAL)
        config = Config(client_id=os.environ['SSI_CLIENT_ID'],api_key=os.environ['SSI_API_KEY'],
                        api_secret=os.environ['SSI_API_SECRET'],timeout_ms=30000,
                        max_retries=0,log_level='CRITICAL')
        remaining = []
        with Auth(config) as auth:
            auth.authenticate()
            with Data(auth) as client:
                market = MarketSession(auth,client.market_data)
                for failure in failures:
                    symbol = failure.get('symbol')
                    if not symbol:
                        remaining.append(failure)
                        continue
                    try:
                        items = market.get_securities_summary_historical(symbol,
                            report['start'].replace('-','/'), report['end'].replace('-','/'))
                        store_rows(db,items,{symbol},report['start'],report['end'],report)
                        report['successful'] += 1
                        report.setdefault('retried_symbols',[]).append(symbol)
                        if not items and symbol not in report['empty']: report['empty'].append(symbol)
                        print(f'Retry {symbol}: {len(items)} source rows',flush=True)
                    except Exception as exc:
                        db.rollback()
                        remaining.append({'symbol':symbol,'type':type(exc).__name__})
        report['original_errors'] = report.get('original_errors',failures)
        report['errors'] = remaining
    # Count real persisted changes instead of attempted writes from a rolled-back window.
    db.execute('ATTACH DATABASE ? AS previous',((ROOT/report['backup']).resolve().as_uri()+'?mode=ro',))
    report['rows_added'] = db.execute('SELECT COUNT(*) FROM bars b LEFT JOIN previous.bars a USING(symbol,day) WHERE a.symbol IS NULL').fetchone()[0]
    report['added_by_date'] = dict(db.execute('SELECT b.day,COUNT(*) FROM bars b LEFT JOIN previous.bars a USING(symbol,day) WHERE a.symbol IS NULL GROUP BY b.day ORDER BY b.day'))
    report['rows_removed'] = db.execute('SELECT COUNT(*) FROM previous.bars a LEFT JOIN bars b USING(symbol,day) WHERE b.symbol IS NULL').fetchone()[0]
    fields = Counter()
    updated = 0
    for old,new in db.execute('SELECT a.payload,b.payload FROM previous.bars a JOIN bars b USING(symbol,day) WHERE a.payload<>b.payload'):
        a,b = json.loads(old),json.loads(new)
        changed = [k for k in a.keys()|b.keys() if a.get(k)!=b.get(k)]
        if changed:
            updated += 1
            fields.update(changed)
    report['rows_updated'] = updated
    report['changed_fields'] = dict(fields)
    report['collection_status'] = 'finished_with_errors' if report['errors'] else 'source_rechecked'
    report['verified_at'] = datetime.now(ZoneInfo('Asia/Ho_Chi_Minh')).isoformat()
    export(db,ROOT/'dist/data.json',report,False)
    result_path.write_text(json.dumps(report,ensure_ascii=False,indent=2),encoding='utf-8')
    db.close()
    from audit import main as audit
    audit()
    print(json.dumps({k:report[k] for k in ('successful','requested','rows_added','rows_updated','rows_removed','errors')},ensure_ascii=False))


if __name__ == '__main__':
    with session_lock():
        main()

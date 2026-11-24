"""Recheck a small, explicit SSI sample before planning data repairs.

Only market data is saved; authentication values and error messages are never logged.
"""
import json
import logging
import os
from datetime import datetime
from pathlib import Path
from zoneinfo import ZoneInfo

from dotenv import load_dotenv
from session_lock import session_lock
from sync import clean, MarketSession

ROOT = Path(__file__).resolve().parents[1]


def main():
    from ssi_sdk import Auth, Data, Config
    load_dotenv(ROOT / '.env')
    logging.getLogger('ssi_sdk').setLevel(logging.CRITICAL)
    report = {'generated_at': datetime.now(ZoneInfo('Asia/Ho_Chi_Minh')).isoformat(),
              'source': 'SSI FastConnect API V3', 'checks': [], 'errors': []}
    try:
        config = Config(client_id=os.environ['SSI_CLIENT_ID'], api_key=os.environ['SSI_API_KEY'],
                        api_secret=os.environ['SSI_API_SECRET'], timeout_ms=15000, max_retries=0,
                        log_level='CRITICAL')
        with Auth(config) as auth:
            auth.authenticate()
            with Data(auth) as client:
                market = MarketSession(auth, client.market_data)
                today = datetime.now(ZoneInfo('Asia/Ho_Chi_Minh')).date().isoformat()
                for symbol, start, end in [('BNW', '2026-04-14', '2026-04-14'),
                                            ('FPT', '2026-11-13', today),
                                            ('CCV', '2026-11-02', '2026-11-13')]:
                    records = clean(market.get_securities_summary_historical(
                        symbol, start.replace('-', '/'), end.replace('-', '/')))
                    report['checks'].append({'symbol': symbol, 'start': start, 'end': end, 'rows': records})
                    print(f'{symbol}: {len(records)} source rows', flush=True)
    except Exception as exc:
        report['errors'].append({'type': type(exc).__name__})
        print('SSI source check failed: ' + type(exc).__name__, flush=True)
    path = ROOT / 'collector/quality-source-check.json'
    path.write_text(json.dumps(report, ensure_ascii=False, indent=2, allow_nan=False), encoding='utf-8')
    return bool(report['errors'])


if __name__ == '__main__':
    with session_lock():
        raise SystemExit(main())

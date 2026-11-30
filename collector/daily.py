"""Refresh SSI data with bounded retries and a durable status for unattended runs."""
import argparse
import json
import os
import sqlite3
import subprocess
import sys
import time
from contextlib import closing
from datetime import date, datetime, timedelta
from pathlib import Path
from tempfile import TemporaryDirectory
from zoneinfo import ZoneInfo
try:
    from session_lock import session_lock
except ModuleNotFoundError:
    from collector.session_lock import session_lock

ROOT = Path(__file__).resolve().parents[1]
VN = ZoneInfo('Asia/Ho_Chi_Minh')
RETRY_DELAYS = (60, 300)


def update_start(database, today):
    """Recheck the latest week, including dates missed while the PC was off."""
    if not database.exists():
        return today - timedelta(days=365)
    with closing(sqlite3.connect(database.as_uri() + '?mode=ro', uri=True,timeout=30)) as db:
        last = db.execute('SELECT MAX(day) FROM bars').fetchone()[0]
    return min(today, date.fromisoformat(last)) - timedelta(days=7) if last else today - timedelta(days=365)


def read_json(path):
    try:
        return json.loads(path.read_text(encoding='utf-8'))
    except (OSError,ValueError):
        return {}


def write_status(status):
    path=ROOT/'collector/daily-status.json'
    tmp=path.with_suffix('.tmp')
    tmp.write_text(json.dumps(status,ensure_ascii=False,indent=2),encoding='utf-8')
    tmp.replace(path)


def catch_up_needed(now, previous, publish_to_pages):
    cutoff = now.replace(hour=20, minute=30, second=0, microsecond=0)
    if now < cutoff:
        first_run = cutoff - timedelta(hours=2)
        cutoff = first_run if now >= first_run else cutoff - timedelta(days=1)
    try:
        last_success = datetime.fromisoformat(previous.get('last_success_at') or '')
    except (TypeError, ValueError):
        return True
    return (
        last_success.utcoffset() is None
        or last_success < cutoff
        or (publish_to_pages and previous.get('pages_exit_code') != 0)
    )


def retryable(code, result):
    if code == 2: return False
    if any(item.get('status_code') in (400,401,403) for item in result.get('failure_details',[])):
        return False
    return code != 0


def run_daily():
    today = datetime.now(VN).date()
    previous=read_json(ROOT/'collector/daily-status.json')
    status={'started_at':datetime.now(VN).isoformat(),'state':'running','attempts':0,
            'last_success_at':previous.get('last_success_at')}
    write_status(status)
    environment={**os.environ,'PYTHONUTF8':'1','PYTHONIOENCODING':'utf-8'}
    result_path=ROOT/'collector/daily-sync-result.json'
    code=1
    with (ROOT/'collector/daily.log').open('a',encoding='utf-8') as log, TemporaryDirectory(prefix='daily-', dir=ROOT/'collector') as staging:
        snapshot = Path(staging)/'data.json'
        try:
            start=update_start(ROOT/'collector/market.sqlite',today)
            log.write(f'\nDaily refresh: {start} to {today}; started {status["started_at"]}\n')
            for attempt in range(len(RETRY_DELAYS)+1):
                status['attempts']=attempt+1
                write_status(status)
                result_path.unlink(missing_ok=True)
                snapshot.unlink(missing_ok=True)
                log.write(f'Daily refresh attempt {attempt+1}/3\n')
                log.flush()
                try:
                    result=subprocess.run([sys.executable,str(ROOT/'collector/sync.py'),
                        '--from',start.isoformat(),'--to',today.isoformat(),
                        '--output',str(snapshot),
                        '--result-file',str(result_path)],cwd=ROOT,stdout=log,stderr=log,
                        env=environment,timeout=3600)
                    code=result.returncode
                except subprocess.TimeoutExpired:
                    code=1
                    log.write('Daily update exceeded one hour; child stopped. Committed records retained.\n')
                run=read_json(result_path)
                status['sync_exit_code']=code
                status['failure_type']=run.get('failure_type')
                log.write(f'Daily refresh exit code: {code}\n')
                log.flush()
                if code == 0 or not retryable(code,run) or attempt == len(RETRY_DELAYS):
                    break
                delay=RETRY_DELAYS[attempt]
                log.write(f'Retrying daily refresh in {delay} seconds.\n')
                log.flush()
                time.sleep(delay)
            if code == 0 or run.get('collection_status') == 'finished_with_errors':
                try:
                    published = subprocess.run([sys.executable, '-m', 'research.publish',
                        '--snapshot', str(snapshot), '--install-snapshot', str(ROOT/'dist/data.json')],
                        cwd=ROOT, stdout=log, stderr=log, env=environment, timeout=3600)
                    status['research_exit_code'] = published.returncode
                except subprocess.TimeoutExpired:
                    status['research_exit_code'] = 1
                    log.write('Research publication exceeded one hour.\n')
                if status['research_exit_code'] != 0:
                    status['failure_type'] = 'ResearchPublicationFailed'
                code = code or status['research_exit_code']
                log.write(f'Research publication exit code: {status["research_exit_code"]}\n')
            log.flush()
            audit=subprocess.run([sys.executable,str(ROOT/'collector/audit.py')],cwd=ROOT,
                                 stdout=log,stderr=log,env=environment,timeout=300)
            status['audit_exit_code']=audit.returncode
            code=code or audit.returncode
            log.write(f'Data quality report exit code: {audit.returncode}\n')
            if code == 0 and (ROOT / '.env.pages').is_file():
                try:
                    pages = subprocess.run(
                        [sys.executable, '-m', 'collector.publish_pages', '--deploy', '--daily-lock-held'],
                        cwd=ROOT, stdout=log, stderr=log, env=environment, timeout=2100,
                    )
                    code = pages.returncode
                except (OSError, subprocess.TimeoutExpired) as exc:
                    code = 1
                    log.write(f'Cloudflare Pages publication failed: {type(exc).__name__}\n')
                status['pages_exit_code'] = code
                if code:
                    status['failure_type'] = 'PagesPublicationFailed'
                log.write(f'Cloudflare Pages publication exit code: {code}\n')
            if code == 0:
                status['last_success_at']=datetime.now(VN).isoformat()
        except Exception as exc:
            status['failure_type']=type(exc).__name__
            log.write('Daily refresh failed: '+type(exc).__name__+'\n')
            code=1
        finally:
            status.update(state='success' if code == 0 else 'failed',exit_code=code,
                          finished_at=datetime.now(VN).isoformat())
            write_status(status)
    return code


def main(catch_up=False):
    with session_lock(ROOT/'collector/daily-update.lock'):
        if catch_up and not catch_up_needed(
            datetime.now(VN), read_json(ROOT / 'collector/daily-status.json'),
            (ROOT / '.env.pages').is_file(),
        ):
            return 0
        return run_daily()


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--catch-up', action='store_true', help='Run only when a scheduled update is due.')
    raise SystemExit(main(catch_up=parser.parse_args().catch_up))

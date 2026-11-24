"""Read-only collection coverage report. No credentials or network access."""
import json
import sqlite3
from contextlib import closing
from pathlib import Path


def main():
    root = Path(__file__).resolve().parents[1]
    path = root / 'collector' / 'market.sqlite'
    if not path.is_file():
        raise SystemExit('No saved database.')
    with closing(sqlite3.connect(path.as_uri() + '?mode=ro', uri=True, timeout=5)) as db:
        # A consistent snapshot even when the collector is committing new windows.
        db.execute('BEGIN')
        rows, symbols, first, last = db.execute(
            'SELECT COUNT(*),COUNT(DISTINCT symbol),MIN(day),MAX(day) FROM bars'
        ).fetchone()
        universe = db.execute('SELECT COUNT(*) FROM securities').fetchone()[0]
        sessions = db.execute('SELECT COUNT(DISTINCT day) FROM bars').fetchone()[0]
        full = db.execute('SELECT COUNT(*) FROM (SELECT symbol FROM bars GROUP BY symbol HAVING COUNT(*)=?)', (sessions,)).fetchone()[0] if sessions else 0
        unchecked = db.execute('SELECT COUNT(*) FROM bars b WHERE NOT EXISTS (SELECT 1 FROM action_checks a WHERE a.day=b.day)').fetchone()[0]
        boards = db.execute("SELECT json_extract(s.payload,'$.board'),COUNT(DISTINCT s.symbol),COUNT(DISTINCT b.symbol),COUNT(b.day) FROM securities s LEFT JOIN bars b ON b.symbol=s.symbol GROUP BY 1").fetchall()
        report = {'rows': rows, 'symbols_with_data': symbols, 'universe': universe,
                  'symbols_without_data': universe-symbols, 'first_date': first, 'last_date': last,
                  'observed_sessions': sessions, 'symbols_on_every_observed_session': full,
                  'rows_without_action_checks': unchecked,
                  'boards': [{'board':b, 'universe':u, 'with_data':n, 'rows':r} for b,u,n,r in boards],
                  'note':'Observed sessions are not an independent exchange calendar. Fewer rows can reflect missing data, listing dates or no trading; coverage does not prove completeness.'}
    print(json.dumps(report, ensure_ascii=False, indent=2))


if __name__ == '__main__':
    main()

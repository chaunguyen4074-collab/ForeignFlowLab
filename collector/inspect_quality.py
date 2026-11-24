"""Offline diagnostic of stored data. Does not read credentials or modify history."""
import json
import math
import sqlite3
from collections import Counter, defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


def main():
    db = sqlite3.connect((ROOT / 'collector/market.sqlite').as_uri() + '?mode=ro', uri=True)
    db.execute('BEGIN')
    print('integrity', db.execute('PRAGMA integrity_check').fetchone()[0])
    print('tables', {t: db.execute(f'SELECT COUNT(*) FROM {t}').fetchone()[0]
                     for t in ('bars', 'securities', 'indices', 'events', 'action_checks')})
    securities = {s: json.loads(p) for s, p in db.execute('SELECT symbol,payload FROM securities')}
    counts, examples, dates = Counter(), defaultdict(list), defaultdict(set)
    fields = ('close_price', 'open_price', 'high_price', 'low_price', 'total_match',
              'total_match_value', 'total_foreign_buy', 'total_foreign_sell',
              'total_foreign_buy_value', 'total_foreign_sell_value')
    rows = {}
    for symbol, day, payload in db.execute('SELECT symbol,day,payload FROM bars ORDER BY symbol,day'):
        r = json.loads(payload)
        rows[symbol, day] = r
        dates[symbol].add(day)
        issues = []
        if symbol not in securities: issues.append('unknown_symbol')
        if r.get('symbol') != symbol or r.get('trading_date') != day: issues.append('key_mismatch')
        for k in fields:
            v = r.get(k)
            if v is None: issues.append('missing_' + k)
            elif isinstance(v, bool) or not isinstance(v, (int, float)) or not math.isfinite(v) or v < 0:
                issues.append('invalid_' + k)
        if r.get('total_match', 0) > 0 and not (r.get('close_price') or 0) > 0: issues.append('traded_without_close')
        if r.get('total_match') == 0: issues.append('zero_volume')
        prices = [r.get(k) for k in ('open_price','high_price','low_price','close_price')]
        if all(isinstance(x, (int,float)) and x > 0 for x in prices):
            o,h,l,c = prices
            if h < max(o,l,c) or l > min(o,h,c): issues.append('inconsistent_ohlc')
        for issue in issues:
            counts[issue] += 1
            if len(examples[issue]) < 5: examples[issue].append([symbol,day])
    sessions = sorted(set().union(*dates.values()))
    positions = {d:i for i,d in enumerate(sessions)}
    gaps = []
    for symbol, days in dates.items():
        ordered = sorted(days)
        missing = [d for a,b in zip(ordered, ordered[1:]) for d in sessions[positions[a]+1:positions[b]]]
        if missing: gaps.append({'symbol':symbol,'count':len(missing),'first':missing[0],'last':missing[-1]})
    snapshot = json.loads((ROOT / 'dist/data.json').read_text(encoding='utf-8'))
    snap_rows = {(r['symbol'],r['trading_date']):{k:v for k,v in r.items() if k not in ('actions_checked','corporate_event','data_quality_issues')} for r in snapshot['rows']}
    print(json.dumps({'issues':counts,'examples':examples,'first':sessions[0],'last':sessions[-1],
        'sessions':len(sessions),'latest_rows':sum(sessions[-1] in ds for ds in dates.values()),
        'empty':[s for s in securities if s not in dates],
        'internal_gaps':sorted(gaps,key=lambda x:-x['count'])[:20],
        'symbols_with_internal_gaps':len(gaps),'internal_missing':sum(x['count'] for x in gaps),
        'snapshot_meta':{**{k:snapshot['meta'].get(k) for k in ('source','mode','generated_at','flow_scope_verified')},
                         'collection_status':snapshot['meta'].get('run',{}).get('collection_status')},'snapshot_rows':len(snapshot['rows']),
        'snapshot_duplicate_rows':len(snapshot['rows'])-len(snap_rows),
        'snapshot_missing_keys':len(rows.keys()-snap_rows.keys()),
        'snapshot_extra_keys':len(snap_rows.keys()-rows.keys()),
        'snapshot_changed_rows':sum(v!=snap_rows.get(k) for k,v in rows.items()),
        'index_counts':dict(db.execute('SELECT symbol,COUNT(*) FROM indices GROUP BY symbol'))},ensure_ascii=False,indent=2))
    db.close()


if __name__ == '__main__': main()

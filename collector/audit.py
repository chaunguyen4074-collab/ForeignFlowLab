"""Produce an offline coverage report from SQLite, without using SSI credentials."""
import json
import sqlite3
from collections import Counter
from contextlib import closing
from datetime import datetime
from pathlib import Path
from zoneinfo import ZoneInfo
try:
    from quality import bar_issues
except ModuleNotFoundError:
    from collector.quality import bar_issues


def main():
    root = Path(__file__).resolve().parents[1]
    database = root / 'collector' / 'market.sqlite'
    with closing(sqlite3.connect(database.as_uri() + '?mode=ro', uri=True)) as db:
        db.execute('BEGIN')
        sessions = [r[0] for r in db.execute('SELECT DISTINCT day FROM bars ORDER BY day')]
        positions = {d:i for i,d in enumerate(sessions)}
        dates = {}
        for symbol, day in db.execute('SELECT symbol,day FROM bars ORDER BY symbol,day'):
            dates.setdefault(symbol, []).append(day)
        securities = [json.loads(r[0]) for r in db.execute('SELECT payload FROM securities ORDER BY symbol')]
        unchecked = db.execute('SELECT COUNT(*) FROM bars b WHERE NOT EXISTS (SELECT 1 FROM action_checks a WHERE a.day=b.day)').fetchone()[0]
        index_counts = dict(db.execute('SELECT symbol,COUNT(*) FROM indices GROUP BY symbol'))
        issue_counts = Counter()
        invalid_rows = []
        for symbol, day, payload in db.execute('SELECT symbol,day,payload FROM bars ORDER BY symbol,day'):
            row = json.loads(payload)
            issues = bar_issues(row)
            if row.get('symbol') != symbol or row.get('trading_date') != day:
                issues.append('key_mismatch')
            if issues:
                issue_counts.update(issues)
                invalid_rows.append({'symbol':symbol,'day':day,'issues':issues})
        missing_indices = {}
        for symbol in ('VNINDEX','HNXINDEX','UPCOMINDEX'):
            available = {r[0] for r in db.execute('SELECT day FROM indices WHERE symbol=?',(symbol,))}
            missing_indices[symbol] = [d for d in sessions if d not in available]
    details = []
    boards = {}
    for security in securities:
        symbol = security['symbol']
        days = dates.get(symbol, [])
        internal = sum(positions[b]-positions[a]-1 for a,b in zip(days,days[1:]))
        record = {'symbol':symbol, 'board':security.get('board'), 'rows':len(days),
                  'first':days[0] if days else None, 'last':days[-1] if days else None,
                  'internal_missing_observed_sessions':internal,
                  'latest_observed_session_missing':bool(sessions and (not days or days[-1] != sessions[-1])),
                  'status':'empty' if not days else 'all_observed_sessions' if len(days)==len(sessions) else 'partial_observed_sessions'}
        details.append(record)
        board = boards.setdefault(record['board'], {'universe':0,'with_data':0,'empty':0,'rows':0})
        board['universe']+=1
        board['with_data']+=bool(days)
        board['empty']+=not days
        board['rows']+=len(days)
    empty = [r['symbol'] for r in details if not r['rows']]
    total = sum(r['rows'] for r in details)
    report = {'generated_at':datetime.now(ZoneInfo('Asia/Ho_Chi_Minh')).isoformat(),
              'first':sessions[0] if sessions else None, 'last':sessions[-1] if sessions else None,
              'universe':len(securities), 'rows':total, 'observed_sessions':len(sessions),
              'with_data':len(securities)-len(empty), 'empty_symbols':empty,
              'all_observed_sessions':sum(r['status']=='all_observed_sessions' for r in details),
              'missing_symbol_sessions':len(securities)*len(sessions)-total,
              'rows_without_action_checks':unchecked, 'index_rows':index_counts,
              'validation':{'rows_with_issues':len(invalid_rows),'issue_counts':dict(issue_counts),'rows':invalid_rows},
              'missing_index_sessions':missing_indices,
              'internal_missing_observed_sessions':sum(r['internal_missing_observed_sessions'] for r in details),
              'boards':boards, 'symbols':details,
              'limitation':'Observed sessions are inferred from collected stock data, not an independent exchange calendar. Empty/partial records do not establish suspension, delisting, no trading or an API fault.'}
    recheck_path = root / 'collector' / 'empty-recheck-result.json'
    if recheck_path.is_file():
        report['empty_recheck'] = json.loads(recheck_path.read_text(encoding='utf-8'))
    repair_path = root / 'collector' / 'quality-repair-result.json'
    if repair_path.is_file():
        repair=json.loads(repair_path.read_text(encoding='utf-8'))
        report['source_recheck']={k:repair.get(k) for k in
            ('generated_at','finished_at','verified_at','start','end','collection_status','requested','successful',
             'rows_added','rows_updated','rows_removed','added_by_date','changed_fields','empty','errors','backup')}
    json_path = root / 'collector' / 'coverage-report.json'
    json_path.write_text(json.dumps(report,ensure_ascii=False,indent=2),encoding='utf-8')
    lines = ['# Báo cáo độ phủ dữ liệu SSI', '',
             f"Cập nhật: {report['generated_at']}. Khoảng dữ liệu: {report['first']} – {report['last']}.", '',
             f"- {total:,} bản ghi; {report['with_data']:,}/{len(securities):,} mã có dữ liệu.",
             f"- {len(sessions)} ngày có dữ liệu được quan sát; {report['all_observed_sessions']} mã có bản ghi ở tất cả các ngày này.",
             f"- {len(empty)} mã chưa có bản ghi; {report['missing_symbol_sessions']:,} ô mã–phiên trống.",
             f'- {unchecked:,} bản ghi chưa có kiểm tra sự kiện doanh nghiệp.', '',
             f'- {len(invalid_rows):,} bản ghi có cờ chất lượng; giữ nguyên dữ liệu nguồn, loại lợi suất liên quan khỏi phân tích.',
             f"- {report['internal_missing_observed_sessions']:,} ô trống nằm giữa ngày đầu và ngày cuối của từng mã; chưa xác định là lỗi nguồn hay không phát sinh giao dịch.", '',
             '| Sàn | Danh mục | Có dữ liệu | Rỗng | Bản ghi |',
             '|---|---:|---:|---:|---:|']
    for name, values in sorted(boards.items()):
        lines.append(f"| {name} | {values['universe']} | {values['with_data']} | {values['empty']} | {values['rows']:,} |")
    lines += ['', '## Kiểm tra tính hợp lệ', '',
              'Kiểm tra ngày, mã, kiểu số, giá trị âm/không hữu hạn và quan hệ Open/High/Low/Close. Giá nguồn không được tự sửa bằng nội suy.', '',
              '| Mã | Ngày | Cờ chất lượng |', '|---|---|---|']
    for row in invalid_rows[:100]:
        lines.append(f"| {row['symbol']} | {row['day']} | {', '.join(row['issues'])} |")
    if not invalid_rows: lines.append('| — | — | Không phát hiện vi phạm các kiểm tra trên |')
    lines += ['', f"Chỉ số: {index_counts}. Số phiên thiếu: { {k:len(v) for k,v in missing_indices.items()} }.", '',
              'SDK SSI mặc định một số trường bị thiếu thành 0 khi phân tích phản hồi. Với bản ghi cũ chỉ lưu mô hình SDK, không thể phân biệt chắc chắn số 0 thật và trường nguồn bị thiếu. Không tự đổi toàn bộ số 0 thành dữ liệu trống.', '']
    if 'source_recheck' in report:
        repair=report['source_recheck']
        lines += ['## Đối chiếu lại với SSI', '',
                  f"Phạm vi {repair['start']} – {repair['end']}; trạng thái {repair['collection_status']}. Đã truy vấn {repair['successful']}/{repair['requested']} mã.",
                  f"Bổ sung {repair['rows_added']} bản ghi; cập nhật {repair['rows_updated']} bản ghi thay đổi theo SSI; {len(repair['errors'] or [])} lỗi.",
                  f"Bản sao trước khi sửa: `{repair['backup']}`.", '',
                  'Nguồn trả rỗng không chứng minh mã bị đình chỉ/hủy niêm yết hoặc dữ liệu đã đầy đủ.', '']
    lines += ['', '## Mã chưa có bản ghi', '', ', '.join(empty) or 'Không có.', '',
              '## Cách sử dụng', '',
              'Chỉ phân tích mã có đủ quan sát hợp lệ trong khoảng chọn. Không thay ô trống bằng 0, không suy ra lợi suất qua phiên bị thiếu.', '',
              'Ngày quan sát chưa phải lịch giao dịch độc lập. Ít bản ghi có thể liên quan đến thời gian niêm yết, giao dịch không liên tục hoặc thiếu dữ liệu nguồn; báo cáo này chưa xác định nguyên nhân. Truy vấn không báo lỗi không đồng nghĩa lịch sử đầy đủ.', '',
              'Danh sách chi tiết từng mã, ngày đầu/cuối và khoảng trống nội bộ: `collector/coverage-report.json`.', '',
              'Chỉ bật `--verify-flow-scope` sau khi được SSI xác nhận các trường dòng tiền và tổng giá trị giao dịch cùng phạm vi.', '']
    if 'empty_recheck' in report:
        recheck = report['empty_recheck']
        lines += ['## Kết quả truy vấn lại danh sách rỗng', '',
                  f"Lúc {recheck['generated_at']}, đã truy vấn lại {recheck['requested']} mã trong khoảng {recheck['start']} – {recheck['end']}. Kết quả: {len(recheck['empty_after_recheck'])} mã vẫn trả rỗng, {len(recheck['errors'])} lỗi truy xuất, {recheck['rows_added']} bản ghi bổ sung.", '',
                  'Không tự động truy vấn lặp lại danh sách này. Cần đối chiếu với SSI để xác nhận nguyên nhân và phạm vi lịch sử được cung cấp.', '']
    (root / 'DATA_QUALITY.md').write_text('\n'.join(lines),encoding='utf-8')
    print(f'Coverage report: {total} rows; {report["with_data"]}/{len(securities)} symbols with data; {len(empty)} empty.')


if __name__ == '__main__':
    main()

import type { ReactNode } from 'react';
import { number, periodLabel } from '../services/dashboardData';

export interface DateRange {
  start: string;
  end: string;
}

export function DateControls({ dates, range, onChange }: {
  dates: readonly string[]; range: DateRange; onChange: (next: DateRange) => void;
}) {
  const first = dates[0];
  const last = dates.at(-1);
  return <div className="ff-filter ff-date">
    <label>Từ ngày<input type="date" min={first} max={range.end} value={range.start} onChange={event => {
      if (event.target.value && event.target.validity.valid) onChange({ ...range, start: event.target.value });
    }} /></label>
    <label>Đến ngày<input type="date" min={range.start} max={last} value={range.end} onChange={event => {
      if (event.target.value && event.target.validity.valid) onChange({ ...range, end: event.target.value });
    }} /></label>
    <div className="ff-quick" aria-label="Khoảng phiên">{[20, 60, 0].map(count =>
      <button type="button" key={count} onClick={() => onChange({ start: dates[Math.max(0, count ? dates.length - count : 0)], end: last! })}>
        {count ? `${count} phiên` : 'Toàn bộ'}
      </button>)}</div>
  </div>;
}

export function sessionBounds(dates: readonly string[], range: DateRange) {
  const from = dates.findIndex(date => date >= range.start);
  let through = dates.length - 1;
  while (through >= 0 && dates[through] > range.end) through--;
  return from < 0 || through < from ? [dates.length, dates.length - 1] : [from, through];
}

export function Metric({ label, value, unit, note, tone }: {
  label: string; value: string; unit?: string; note?: string; tone?: string;
}) {
  return <div className="ff-metric"><span>{label}</span><strong className={tone}>{value}{unit && <small>{unit}</small>}</strong>{note && <span>{note}</span>}</div>;
}

export function Panel({ title, detail, children, className = '' }: {
  title: string; detail?: string; children: ReactNode; className?: string;
}) {
  return <section className={`ff-panel ${className}`}><div className="ff-panel-heading"><h2>{title}</h2>
    {detail && <p>{detail}</p>}</div>{children}</section>;
}

export function Empty({ children }: { children: ReactNode }) {
  return <div className="ff-empty" role="status">{children}</div>;
}

export function PValue({ value }: { value: number | null | undefined }) {
  return <>{value != null && value > 0 && value < 0.0001 ? value.toExponential(2) : number(value, 4)}</>;
}

export function rangeText(dates: readonly string[]) {
  return dates.length ? `${periodLabel(dates[0])} – ${periodLabel(dates.at(-1))}` : 'Chưa có kỳ mẫu';
}

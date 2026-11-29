export const boardLabel = (board: string) => board === 'UPCOM' ? 'UPCoM' : board;
export const periodLabel = (date: string | null | undefined) => date ? date.split('-').reverse().join('/') : '—';
const formats = new Map<number, Intl.NumberFormat>();
export function number(value: number | null | undefined, digits = 0) {
  if (value == null || !Number.isFinite(value)) return '—';
  let format = formats.get(digits);
  if (!format) {
    format = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: digits });
    formats.set(digits, format);
  }
  return format.format(value);
}
export const billions = (value: number | null | undefined) => value == null ? null : value / 1e9;
export const sign = (value: number | null | undefined) =>
  value == null || value === 0 ? '' : value > 0 ? 'ff-inflow' : 'ff-outflow';

export const fixed = (value: number, digits = 1) => Number.isFinite(value)
  ? (value !== 0 && Math.abs(value) < 10 ** -digits ? value.toExponential(2) : value.toFixed(digits))
  : '—';
export const formatSigned = (value: number, digits = 2) =>
  Number.isFinite(value) ? `${value > 0 ? '+' : ''}${fixed(value, digits)}` : '—';

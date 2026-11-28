import { lazy, Suspense } from 'react';
import type { EChartsCoreOption } from 'echarts/core';
import { number } from '../services/dashboardData';

const DashboardCanvas = lazy(() => import('./DashboardCanvas'));

export const chartColors = ['#126f70', '#7861ac', '#2472b7', '#b36d17', '#b04973', '#54696a'];
export const flowColor = (value: number) => value >= 0 ? '#18837b' : '#b95547';
export function chartAxes(dates: readonly string[], unit: string, dark: boolean) {
  const text = dark ? '#bdccc9' : '#526761';
  return {
    color: chartColors,
    textStyle: { color: text, fontFamily: 'Plus Jakarta Sans, system-ui, sans-serif' },
    animation: false,
    grid: { left: 12, right: 22, top: 31, bottom: 44, containLabel: true },
    tooltip: { trigger: 'axis', confine: true, valueFormatter: (value: unknown) => typeof value === 'number' ? number(value, 2) : String(value ?? '—') },
    legend: { type: 'scroll', top: 0, textStyle: { color: text } },
    dataZoom: [{ type: 'inside' }, { type: 'slider', height: 17, bottom: 7, textStyle: { color: text } }],
    xAxis: { type: 'category', data: dates, axisLabel: { color: text, hideOverlap: true, formatter: (date: string) => date.slice(5).split('-').reverse().join('/') } },
    yAxis: { type: 'value', scale: true, name: unit, nameTextStyle: { color: text }, axisLabel: { color: text }, splitLine: { lineStyle: { color: dark ? '#314343' : '#e1e9e5' } } },
  };
}

export function DashboardChart({ label, option }: { label: string; option: EChartsCoreOption }) {
  return <Suspense fallback={<div className="ff-chart" role="status">Đang tải biểu đồ…</div>}>
    <DashboardCanvas label={label} option={option} />
  </Suspense>;
}

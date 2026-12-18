'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Chart,
  BarController,
  LineController,
  PieController,
  DoughnutController,
  ScatterController,
  CategoryScale,
  LinearScale,
  BarElement,
  PointElement,
  LineElement,
  ArcElement,
  Tooltip,
  Legend,
  Filler,
} from 'chart.js';
import { useTheme } from '@/components/ThemeContext';

Chart.register(
  BarController,
  LineController,
  PieController,
  DoughnutController,
  ScatterController,
  CategoryScale,
  LinearScale,
  BarElement,
  PointElement,
  LineElement,
  ArcElement,
  Tooltip,
  Legend,
  Filler
);

export type ChartViewType = 'bar' | 'line' | 'pie' | 'pareto' | 'histogram' | 'scatter' | 'table';

const CHART_TYPE_OPTIONS: { id: ChartViewType; label: string }[] = [
  { id: 'bar', label: 'Bar' },
  { id: 'line', label: 'Line' },
  { id: 'pie', label: 'Pie' },
  { id: 'pareto', label: 'Pareto' },
  { id: 'histogram', label: 'Histogram' },
  { id: 'scatter', label: 'Scatter' },
  { id: 'table', label: 'Table' },
];

const PALETTE = [
  '#2563eb',
  '#3b82f6',
  '#f59e0b',
  '#f43f5e',
  '#8b5cf6',
  '#10b981',
  '#06b6d4',
  '#ec4899',
  '#64748b',
  '#eab308',
  '#14b8a6',
];

interface FlexibleChartCardProps {
  title: string;
  subtitle?: string;
  badgeText?: string;
  icon?: React.ReactNode;
  labels: string[];
  values: number[];
  valueLabel?: string;
  defaultType?: ChartViewType;
  emptyLabel?: string;
  heightClass?: string;
  onSelectLabel?: (label: string) => void;
}

export function FlexibleChartCard({
  title,
  subtitle,
  badgeText,
  icon,
  labels,
  values,
  valueLabel = 'Count',
  defaultType = 'bar',
  emptyLabel = 'No Data',
  heightClass = 'h-64 sm:h-72',
  onSelectLabel,
}: FlexibleChartCardProps) {
  const { isDark } = useTheme();
  const [chartType, setChartType] = useState<ChartViewType>(defaultType);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const chartRef = useRef<Chart | null>(null);
  const onSelectRef = useRef(onSelectLabel);
  onSelectRef.current = onSelectLabel;

  const normalized = useMemo(() => {
    const cleanLabels = labels.length > 0 ? labels : [emptyLabel];
    const cleanValues = values.length > 0 ? values.map((v) => Number(v) || 0) : [0];
    const total = cleanValues.reduce((a, b) => a + b, 0);

    // Pareto: sorted descending + cumulative %
    const pairs = cleanLabels.map((lbl, idx) => ({
      label: lbl,
      value: cleanValues[idx] ?? 0,
    }));
    const sortedPairs = [...pairs].sort((a, b) => b.value - a.value);
    let running = 0;
    const paretoRows = sortedPairs.map((p) => {
      running += p.value;
      const pct = total > 0 ? Number(((p.value / total) * 100).toFixed(1)) : 0;
      const cumPct = total > 0 ? Number(((running / total) * 100).toFixed(1)) : 0;
      return { ...p, pct, cumPct };
    });

    // Histogram: bin values into 5 equal-width frequency buckets
    const maxVal = Math.max(...cleanValues, 0);
    const minVal = Math.min(...cleanValues, 0);
    const binCount = 5;
    const span = Math.max(1, maxVal - minVal);
    const step = Math.max(1, Math.ceil(span / binCount));
    const histLabels: string[] = [];
    const histValues: number[] = [];
    for (let b = 0; b < binCount; b++) {
      const lo = minVal + b * step;
      const hi = lo + step - 1;
      histLabels.push(lo === hi ? `${lo}` : `${lo}–${hi}`);
      const cnt = cleanValues.filter((v) =>
        b === binCount - 1 ? v >= lo && v <= Math.max(hi, maxVal) : v >= lo && v <= hi
      ).length;
      histValues.push(cnt);
    }

    return {
      cleanLabels,
      cleanValues,
      total,
      paretoRows,
      histLabels,
      histValues,
    };
  }, [labels, values, emptyLabel]);

  useEffect(() => {
    if (chartType === 'table') {
      if (chartRef.current) {
        chartRef.current.destroy();
        chartRef.current = null;
      }
      return;
    }

    if (!canvasRef.current) return;
    const ctx = canvasRef.current.getContext('2d');
    if (!ctx) return;

    if (chartRef.current) {
      chartRef.current.destroy();
      chartRef.current = null;
    }

    const tickColor = isDark ? '#cbd5e1' : '#64748b';
    const gridColor = isDark ? 'rgba(255,255,255,0.08)' : '#f1f5f9';
    const borderColor = isDark ? '#0f172a' : '#ffffff';
    const { cleanLabels, cleanValues, paretoRows, histLabels, histValues } = normalized;

    let config: any;

    if (chartType === 'pie') {
      const hasData = cleanValues.some((v) => v > 0);
      config = {
        type: 'doughnut',
        data: {
          labels: cleanLabels,
          datasets: [
            {
              label: valueLabel,
              data: cleanValues,
              backgroundColor: hasData
                ? cleanLabels.map((_, i) => PALETTE[i % PALETTE.length])
                : [isDark ? '#334155' : '#e2e8f0'],
              borderWidth: 2,
              borderColor,
            },
          ],
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          animation: false,
          plugins: {
            legend: {
              position: 'right',
              labels: { boxWidth: 11, color: tickColor, font: { size: 10 } },
            },
            tooltip: {
              backgroundColor: 'rgba(15, 23, 42, 0.92)',
              padding: 10,
              cornerRadius: 8,
            },
          },
        },
      };
    } else if (chartType === 'line') {
      config = {
        type: 'line',
        data: {
          labels: cleanLabels,
          datasets: [
            {
              label: valueLabel,
              data: cleanValues,
              borderColor: '#3b82f6',
              backgroundColor: isDark ? 'rgba(59, 130, 246, 0.18)' : 'rgba(37, 99, 235, 0.1)',
              fill: true,
              tension: 0.35,
              pointBackgroundColor: '#3b82f6',
              pointBorderColor: borderColor,
              pointBorderWidth: 2,
              pointRadius: 4.5,
              pointHoverRadius: 6,
              pointHitRadius: 18,
            },
          ],
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          animation: false,
          interaction: { mode: 'index', intersect: false },
          plugins: { legend: { display: false } },
          scales: {
            y: { beginAtZero: true, ticks: { color: tickColor, precision: 0, maxTicksLimit: 6 }, grid: { color: gridColor } },
            x: { ticks: { color: tickColor, font: { size: 10 }, maxRotation: 25, minRotation: 0 }, grid: { display: false } },
          },
        },
      };
    } else if (chartType === 'pareto') {
      config = {
        type: 'bar',
        data: {
          labels: paretoRows.map((r) => r.label),
          datasets: [
            {
              type: 'line',
              label: 'Cumulative %',
              data: paretoRows.map((r) => r.cumPct),
              borderColor: '#f59e0b',
              backgroundColor: '#f59e0b',
              yAxisID: 'y1',
              tension: 0.25,
              pointRadius: 4,
              borderWidth: 2.5,
            },
            {
              type: 'bar',
              label: valueLabel,
              data: paretoRows.map((r) => r.value),
              backgroundColor: '#2563eb',
              borderRadius: 6,
              yAxisID: 'y',
            },
          ],
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          animation: false,
          plugins: {
            legend: { labels: { color: tickColor, font: { size: 10 }, boxWidth: 10 } },
          },
          scales: {
            y: {
              beginAtZero: true,
              position: 'left',
              ticks: { color: tickColor, precision: 0, maxTicksLimit: 6 },
              grid: { color: gridColor },
            },
            y1: {
              beginAtZero: true,
              max: 100,
              position: 'right',
              ticks: { color: '#f59e0b', callback: (v: any) => `${v}%` },
              grid: { drawOnChartArea: false },
            },
            x: { ticks: { color: tickColor, font: { size: 10 }, maxRotation: 25, minRotation: 0 }, grid: { display: false } },
          },
        },
      };
    } else if (chartType === 'histogram') {
      config = {
        type: 'bar',
        data: {
          labels: histLabels,
          datasets: [
            {
              label: 'Frequency (Categories)',
              data: histValues,
              backgroundColor: '#8b5cf6',
              borderColor: borderColor,
              borderWidth: 1,
              barPercentage: 1.0,
              categoryPercentage: 1.0,
            },
          ],
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          animation: false,
          plugins: { legend: { display: false } },
          scales: {
            y: {
              beginAtZero: true,
              title: { display: true, text: 'Frequency', color: tickColor, font: { size: 10 } },
              ticks: { color: tickColor, precision: 0, maxTicksLimit: 6 },
              grid: { color: gridColor },
            },
            x: {
              title: { display: true, text: `${valueLabel} Bins`, color: tickColor, font: { size: 10 } },
              ticks: { color: tickColor, font: { size: 10 } },
              grid: { display: false },
            },
          },
        },
      };
    } else if (chartType === 'scatter') {
      const points = cleanValues.map((v, idx) => ({ x: idx + 1, y: v }));
      config = {
        type: 'scatter',
        data: {
          datasets: [
            {
              label: valueLabel,
              data: points,
              backgroundColor: '#06b6d4',
              borderColor: borderColor,
              borderWidth: 1.5,
              pointRadius: 6,
              pointHoverRadius: 8,
            },
          ],
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          animation: false,
          plugins: {
            legend: { display: false },
            tooltip: {
              callbacks: {
                label: (ctx: any) => {
                  const lbl = cleanLabels[ctx.dataIndex] || `#${ctx.dataIndex + 1}`;
                  return ` ${lbl}: ${ctx.parsed.y}`;
                },
              },
            },
          },
          scales: {
            y: { beginAtZero: true, ticks: { color: tickColor, precision: 0, maxTicksLimit: 6 }, grid: { color: gridColor } },
            x: {
              type: 'linear',
              ticks: {
                color: tickColor,
                stepSize: 1,
                font: { size: 10 },
                callback: (val: any) => {
                  const idx = Number(val) - 1;
                  return cleanLabels[idx] ? cleanLabels[idx].slice(0, 10) : '';
                },
              },
              grid: { color: gridColor },
            },
          },
        },
      };
    } else {
      // Default: 'bar'
      config = {
        type: 'bar',
        data: {
          labels: cleanLabels,
          datasets: [
            {
              label: valueLabel,
              data: cleanValues,
              backgroundColor: '#2563eb',
              borderRadius: 6,
              hoverBackgroundColor: '#1d4ed8',
            },
          ],
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          animation: false,
          plugins: { legend: { display: false } },
          scales: {
            y: { beginAtZero: true, ticks: { color: tickColor, precision: 0, maxTicksLimit: 6 }, grid: { color: gridColor } },
            x: { ticks: { color: tickColor, font: { size: 10 }, maxRotation: 25, minRotation: 0 }, grid: { display: false } },
          },
        },
      };
    }

    if (onSelectRef.current && chartType !== 'histogram') {
      config.options.onClick = (_evt: any, activeEls: any[], chart: Chart) => {
        if (!activeEls.length) return;
        const idx = activeEls[0].index;
        let selectedLabel = '';
        if (chartType === 'pareto') {
          selectedLabel = paretoRows[idx]?.label || '';
        } else if (chartType === 'scatter') {
          selectedLabel = cleanLabels[idx] || '';
        } else {
          selectedLabel = String(chart?.data?.labels?.[idx] || '');
        }
        if (selectedLabel && selectedLabel !== emptyLabel) {
          onSelectRef.current?.(selectedLabel);
        }
      };
    }

    chartRef.current = new Chart(ctx, config);

    return () => {
      if (chartRef.current) {
        chartRef.current.destroy();
        chartRef.current = null;
      }
    };
  }, [chartType, normalized, valueLabel, isDark, emptyLabel]);

  return (
    <div className="bg-white rounded-2xl p-4 sm:p-5 shadow-sm border border-slate-200/90 flex flex-col h-full">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-2">
        <div className="flex items-center space-x-2 min-w-0">
          {icon}
          <div className="min-w-0">
            <h3 className="text-sm sm:text-base font-bold text-slate-900 truncate">{title}</h3>
            {subtitle && <p className="text-[11px] text-slate-500 truncate">{subtitle}</p>}
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0 self-start sm:self-auto">
          {badgeText && (
            <span className="text-[10px] text-blue-600 font-medium hidden md:inline">{badgeText}</span>
          )}
          <select
            value={chartType}
            onChange={(e) => setChartType(e.target.value as ChartViewType)}
            aria-label={`Select chart type for ${title}`}
            className={`px-2.5 py-1 rounded-xl text-[11px] font-bold border focus:outline-none cursor-pointer ${
              isDark
                ? 'bg-slate-800 border-white/15 text-slate-100'
                : 'bg-slate-50 border-slate-200 text-slate-700 hover:border-blue-400'
            }`}
          >
            {CHART_TYPE_OPTIONS.map((opt) => (
              <option key={opt.id} value={opt.id}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {chartType === 'table' ? (
        <div className={`w-full overflow-auto border border-slate-200 rounded-xl ${heightClass}`}>
          <table className="w-full text-left border-collapse text-xs">
            <thead className="sticky top-0 bg-slate-50 text-slate-500 text-[10px] font-bold uppercase border-b border-slate-200">
              <tr>
                <th className="p-2.5">#</th>
                <th className="p-2.5">Category</th>
                <th className="p-2.5 text-right">{valueLabel}</th>
                <th className="p-2.5 text-right">Share %</th>
                <th className="p-2.5 text-right">Cum %</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-slate-700">
              {normalized.paretoRows.map((row, idx) => (
                <tr
                  key={row.label + idx}
                  onClick={() => {
                    if (onSelectLabel && row.label !== emptyLabel) onSelectLabel(row.label);
                  }}
                  className={`hover:bg-slate-50/70 transition ${onSelectLabel ? 'cursor-pointer' : ''}`}
                >
                  <td className="p-2.5 font-mono text-slate-400">{idx + 1}</td>
                  <td className="p-2.5 font-semibold text-slate-900">{row.label}</td>
                  <td className="p-2.5 text-right font-bold text-blue-600">{row.value}</td>
                  <td className="p-2.5 text-right font-semibold">{row.pct}%</td>
                  <td className="p-2.5 text-right font-mono text-slate-500">{row.cumPct}%</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className={`relative w-full flex-grow min-h-[220px] ${heightClass}`}>
          <canvas ref={canvasRef} className={onSelectLabel ? 'cursor-pointer' : ''} />
        </div>
      )}
    </div>
  );
}

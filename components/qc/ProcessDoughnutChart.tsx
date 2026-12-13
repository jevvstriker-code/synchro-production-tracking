'use client';

import React, { useEffect, useRef } from 'react';
import { Chart, DoughnutController, ArcElement, Tooltip, Legend } from 'chart.js';
import { useTheme } from '@/components/ThemeContext';

Chart.register(DoughnutController, ArcElement, Tooltip, Legend);

interface ProcessDoughnutChartProps {
  data: Record<string, number>;
  onSelectStage: (stage: string) => void;
}

export function ProcessDoughnutChart({ data, onSelectStage }: ProcessDoughnutChartProps) {
  const { isDark } = useTheme();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const chartInstance = useRef<Chart | null>(null);
  const onSelectStageRef = useRef(onSelectStage);
  onSelectStageRef.current = onSelectStage;

  useEffect(() => {
    if (!canvasRef.current) return;
    const ctx = canvasRef.current.getContext('2d');
    if (!ctx) return;

    const labels = Object.keys(data);
    const values = Object.values(data);
    const colors = ['#2563eb', '#3b82f6', '#f59e0b', '#f43f5e', '#8b5cf6', '#10b981', '#64748b', '#ec4899'];
    const resolvedLabels = labels.length ? labels : ['No Defect Data'];
    const resolvedValues = values.length ? values : [0];
    const resolvedColors = values.length ? colors.slice(0, labels.length) : [isDark ? '#334155' : '#e2e8f0'];

    if (chartInstance.current) {
      chartInstance.current.data.labels = resolvedLabels;
      if (chartInstance.current.data.datasets[0]) {
        chartInstance.current.data.datasets[0].data = resolvedValues;
        chartInstance.current.data.datasets[0].backgroundColor = resolvedColors;
        (chartInstance.current.data.datasets[0] as any).borderColor = isDark ? '#0f172a' : '#ffffff';
      }
      if (chartInstance.current.options.plugins?.legend?.labels) {
        chartInstance.current.options.plugins.legend.labels.color = isDark ? '#e2e8f0' : '#64748b';
      }
      chartInstance.current.update('none');
      return;
    }

    chartInstance.current = new Chart(ctx, {
      type: 'doughnut',
      data: {
        labels: resolvedLabels,
        datasets: [
          {
            data: resolvedValues,
            backgroundColor: resolvedColors,
            borderWidth: 2,
            borderColor: isDark ? '#0f172a' : '#ffffff',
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
            labels: {
              boxWidth: 12,
              color: isDark ? '#e2e8f0' : '#64748b',
              font: { size: 11 },
            },
          },
          tooltip: {
            backgroundColor: 'rgba(15, 23, 42, 0.9)',
            padding: 10,
            cornerRadius: 8,
            callbacks: {
              label: (context) => ` ${context.label}: ${context.raw} defects`,
            },
          },
        },
        onClick: (_evt, activeEls, chart) => {
          if (activeEls.length > 0) {
            const index = activeEls[0].index;
            const stageLabel = String(chart?.data?.labels?.[index] || '');
            if (stageLabel && stageLabel !== 'No Defect Data' && onSelectStageRef.current) {
              onSelectStageRef.current(stageLabel);
            }
          }
        },
      },
    });

    return () => {
      if (chartInstance.current) {
        chartInstance.current.destroy();
        chartInstance.current = null;
      }
    };
  }, [data, isDark]);

  return (
    <div className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200/90 shadow-sm flex flex-col h-full">
      <div className="flex justify-between items-center mb-3">
        <h3 className="text-sm font-bold text-slate-900">Process-wise Defect Breakdown</h3>
        <span className="text-[10px] text-blue-600 font-medium">Click slice to drill down</span>
      </div>
      <div className="relative flex-grow min-h-[220px] w-full">
        <canvas ref={canvasRef} className="cursor-pointer" />
      </div>
    </div>
  );
}

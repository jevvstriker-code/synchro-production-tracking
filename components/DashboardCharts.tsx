'use client';

import React from 'react';
import { AlertTriangle, TrendingUp, Layers } from 'lucide-react';
import { FlexibleChartCard } from '@/components/FlexibleChartCard';

interface DashboardChartsProps {
  delayCauses: { [reason: string]: number };
  stageVelocity: { stageName: string; completedCount: number }[];
  lineBreakdown: {
    lineName: string;
    total: number;
    active: number;
    completed: number;
    delays: number;
    efficiency: number;
  }[];
  onSelectLine: (lineName: string) => void;
  onSelectDelayReason?: (reason: string) => void;
  onSelectStage?: (stageLabel: string) => void;
}

export function DashboardCharts({
  delayCauses,
  stageVelocity,
  lineBreakdown,
  onSelectLine,
  onSelectDelayReason,
  onSelectStage,
}: DashboardChartsProps) {
  const delayLabels = Object.keys(delayCauses);
  const delayValues = Object.values(delayCauses);

  const velocityLabels = stageVelocity.map((s) => s.stageName.split(' ')[0] + ' ' + (s.stageName.split(' ')[1] || ''));
  const velocityValues = stageVelocity.map((s) => s.completedCount);

  return (
    <div className="space-y-4 sm:space-y-6">
      {/* Assembly Lines 1 to 7 Status Bar Grid */}
      <div className="bg-white rounded-2xl p-4 sm:p-5 shadow-sm border border-slate-200/90">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center space-x-2.5">
            <div className="p-2 bg-blue-50 text-blue-600 rounded-xl">
              <Layers className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-sm sm:text-base font-bold text-slate-900 tracking-tight flex items-center space-x-2">
                <span>Assembly Lines Overview</span>
                <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 border border-blue-200">
                  Lines 1–7 Active
                </span>
              </h2>
              <p className="text-xs text-slate-500">Live shop floor throughput &amp; line workload distribution</p>
            </div>
          </div>
          <span className="text-xs text-slate-400 hidden sm:inline font-medium">Click line to filter</span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2.5 sm:gap-3">
          {lineBreakdown.map((line, idx) => (
            <div
              key={line.lineName}
              onClick={() => onSelectLine(line.lineName)}
              className="bg-slate-50 hover:bg-blue-50/60 border border-slate-200 hover:border-blue-300 p-3 rounded-xl cursor-pointer transition-all duration-200 shadow-2xs group"
            >
              <div className="flex items-center justify-between mb-1.5">
                <span className="font-bold text-xs text-slate-800 group-hover:text-blue-600 transition">
                  Line {idx + 1}
                </span>
                <span className="text-[10px] bg-blue-100 text-blue-800 font-bold px-1.5 py-0.2 rounded-md">
                  {line.total}
                </span>
              </div>
              <div className="flex justify-between text-[11px] text-slate-500 mb-1.5 font-medium">
                <span>Act: <strong className="text-slate-800">{line.active}</strong></span>
                <span>Done: <strong className="text-emerald-600">{line.completed}</strong></span>
              </div>
              <div className="w-full bg-slate-200 rounded-full h-1.5 overflow-hidden">
                <div
                  className="bg-blue-600 h-full rounded-full transition-all duration-500"
                  style={{ width: `${line.efficiency}%` }}
                ></div>
              </div>
              <div className="text-[10px] text-blue-600 mt-1 text-right font-medium">
                {line.efficiency}% eff.
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Two Analytics Charts: Bottlenecks & Velocity (Each supports Bar, Line, Pie, Pareto, Histogram, Scatter, Table) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-6">
        <FlexibleChartCard
          title="Delay & Bottleneck Analytics"
          subtitle="Cumulative root causes triggering workstation wait times."
          badgeText="Click to view details"
          icon={
            <div className="p-2 bg-amber-50 text-amber-600 rounded-xl shrink-0">
              <AlertTriangle className="w-4 h-4" />
            </div>
          }
          labels={delayLabels}
          values={delayValues}
          valueLabel="Delays"
          defaultType="bar"
          emptyLabel="No Delays Logged"
          onSelectLabel={onSelectDelayReason}
        />

        <FlexibleChartCard
          title="11 Manufacturing Stages Velocity"
          subtitle="Panel throughput clearing each sequential manufacturing stage."
          badgeText="Click to view details"
          icon={
            <div className="p-2 bg-blue-50 text-blue-600 rounded-xl shrink-0">
              <TrendingUp className="w-4 h-4" />
            </div>
          }
          labels={velocityLabels}
          values={velocityValues}
          valueLabel="Completed"
          defaultType="line"
          emptyLabel="No Stage Data"
          onSelectLabel={onSelectStage}
        />
      </div>
    </div>
  );
}

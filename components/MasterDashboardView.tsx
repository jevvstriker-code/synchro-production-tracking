'use client';

import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import Image from 'next/image';
import {
  Activity,
  Zap,
  ShieldAlert,
  CheckCircle2,
  Clock,
  Layers,
  Microscope,
  Bell,
  Calendar,
  Maximize2,
  Minimize2,
  RefreshCw,
  Radio,
  ArrowRight,
  Cpu,
  Gauge,
  Target,
  SlidersHorizontal,
  X,
  Save,
  Power,
} from 'lucide-react';
import { JobCard, AssemblyLine, PRODUCTION_STAGES, ReworkRecord, QCDashboardMetrics, QCRecord } from '@/types';
import { qcService } from '@/services/qcService';
import { supabase } from '@/lib/supabase/client';
import { formatDisplayDate, formatISTTime } from '@/lib/timeUtils';
import { useTheme } from '@/components/ThemeContext';
import { useAuth } from '@/components/AuthContext';

type DisplayTimeMode = 'live' | 'today' | 'week' | 'month' | 'custom';

interface MasterDashboardViewProps {
  jobCards: JobCard[];
  assemblyLines: AssemblyLine[];
  activeQCAlerts: ReworkRecord[];
  acceptedFinalSet: Set<string>;
  onNavigateTab: (tab: string) => void;
  onOpenPanelWizard?: (jobCardNo: string) => void;
  onRefreshAll?: () => Promise<void> | void;
}

interface RunningTimerRow {
  id: string;
  job_card_id: string;
  stage_name: string;
  is_timer_paused: boolean;
  started_at?: string | null;
}

interface CompletedStageRow {
  id: string;
  job_card_id: string;
  stage_index: number;
  stage_name: string;
  end_date?: string | null;
  completed_at?: string | null;
}

interface ProcessTargetRow {
  stage_index: number;
  stage_name: string;
  daily_target: number;
  updated_by?: string | null;
  updated_at?: string | null;
}

function toISODate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function getDefaultTargets(): Record<number, number> {
  const defaults: Record<number, number> = {};
  PRODUCTION_STAGES.forEach((_, idx) => {
    defaults[idx] = 5;
  });
  return defaults;
}

export function MasterDashboardView({
  jobCards,
  assemblyLines,
  activeQCAlerts,
  acceptedFinalSet,
  onNavigateTab,
  onOpenPanelWizard,
  onRefreshAll,
}: MasterDashboardViewProps) {
  const { isDark } = useTheme();
  const { currentUser, isAdmin, isDeveloper } = useAuth();
  const containerRef = useRef<HTMLDivElement>(null);

  const canEditTargets =
    isAdmin ||
    isDeveloper ||
    currentUser?.role === 'supervisor' ||
    currentUser?.role === 'ppc' ||
    !!currentUser?.permissions?.can_update_stages ||
    !!currentUser?.permissions?.can_create_job_cards;

  const [timeMode, setTimeMode] = useState<DisplayTimeMode>('live');
  const [customStart, setCustomStart] = useState<string>(() => toISODate(new Date()));
  const [customEnd, setCustomEnd] = useState<string>(() => toISODate(new Date()));
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [now, setNow] = useState<Date>(() => new Date());
  const [isRefreshing, setIsRefreshing] = useState(false);

  const [qcMetrics, setQcMetrics] = useState<QCDashboardMetrics | null>(null);
  const [latestQCRecords, setLatestQCRecords] = useState<(QCRecord & { log_date?: string; employee_name?: string })[]>([]);
  const [runningTimers, setRunningTimers] = useState<RunningTimerRow[]>([]);
  const [completedStages, setCompletedStages] = useState<CompletedStageRow[]>([]);
  const [activeJobCardIdsInRange, setActiveJobCardIdsInRange] = useState<Set<string>>(() => new Set());

  const [processTargets, setProcessTargets] = useState<Record<number, number>>(getDefaultTargets);
  const [targetsUpdatedBy, setTargetsUpdatedBy] = useState<string>('System Default');
  const [isTargetModalOpen, setIsTargetModalOpen] = useState(false);
  const [draftTargets, setDraftTargets] = useState<Record<number, number>>(getDefaultTargets);
  const [bulkTargetValue, setBulkTargetValue] = useState<string>('5');
  const [isSavingTargets, setIsSavingTargets] = useState(false);

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    const handleFsChange = () => setIsFullscreen(!!document.fullscreenElement);
    document.addEventListener('fullscreenchange', handleFsChange);
    return () => document.removeEventListener('fullscreenchange', handleFsChange);
  }, []);

  const toggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement && containerRef.current) {
        await containerRef.current.requestFullscreen();
      } else if (document.fullscreenElement) {
        await document.exitFullscreen();
      }
    } catch {
      // Ignore if browser blocks fullscreen
    }
  };

  const dateRange = useMemo(() => {
    const today = new Date();
    const todayStr = toISODate(today);

    if (timeMode === 'live') {
      return {
        qcPeriod: 'all',
        start: undefined,
        end: undefined,
        targetStart: todayStr,
        targetEnd: todayStr,
        daysCount: 1,
        label: 'LIVE PLANT TELEMETRY',
      };
    }
    if (timeMode === 'today') {
      return {
        qcPeriod: 'custom',
        start: todayStr,
        end: todayStr,
        targetStart: todayStr,
        targetEnd: todayStr,
        daysCount: 1,
        label: `TODAY • ${formatDisplayDate(todayStr)}`,
      };
    }
    if (timeMode === 'week') {
      const weekStart = new Date(today);
      const day = weekStart.getDay();
      const diff = day === 0 ? 6 : day - 1;
      weekStart.setDate(weekStart.getDate() - diff);
      const startStr = toISODate(weekStart);
      const daysCount = Math.max(1, Math.round((today.getTime() - weekStart.getTime()) / 86400000) + 1);
      return {
        qcPeriod: 'custom',
        start: startStr,
        end: todayStr,
        targetStart: startStr,
        targetEnd: todayStr,
        daysCount,
        label: `THIS WEEK • ${formatDisplayDate(startStr)} → ${formatDisplayDate(todayStr)}`,
      };
    }
    if (timeMode === 'month') {
      const monthStart = new Date(today.getFullYear(), today.getMonth(), 1);
      const startStr = toISODate(monthStart);
      const daysCount = Math.max(1, today.getDate());
      return {
        qcPeriod: 'custom',
        start: startStr,
        end: todayStr,
        targetStart: startStr,
        targetEnd: todayStr,
        daysCount,
        label: `THIS MONTH • ${formatDisplayDate(startStr)} → ${formatDisplayDate(todayStr)}`,
      };
    }
    const s = customStart || todayStr;
    const e = customEnd || todayStr;
    const sDate = new Date(s);
    const eDate = new Date(e);
    const daysCount = Math.max(1, Math.round((eDate.getTime() - sDate.getTime()) / 86400000) + 1);
    return {
      qcPeriod: 'custom',
      start: s,
      end: e,
      targetStart: s,
      targetEnd: e,
      daysCount,
      label: `CUSTOM • ${formatDisplayDate(s)} → ${formatDisplayDate(e)}`,
    };
  }, [timeMode, customStart, customEnd]);

  // Fetch QC metrics, latest QC records, live running stage timers, completed stages, AND Supabase process_targets
  const loadMasterTelemetry = useCallback(async () => {
    try {
      const [metricsRes, registersRes, timersRes, completedRes, startedRes, targetsRes] = await Promise.all([
        qcService.getDashboardMetrics(dateRange.qcPeriod, dateRange.start, dateRange.end),
        qcService.getAllRegisters(dateRange.qcPeriod, dateRange.start, dateRange.end),
        supabase
          .from('stage_logs')
          .select('id, job_card_id, stage_name, is_timer_paused, started_at')
          .eq('status', 'in_progress'),
        supabase
          .from('stage_logs')
          .select('id, job_card_id, stage_index, stage_name, end_date, completed_at')
          .eq('status', 'completed')
          .gte('end_date', dateRange.targetStart)
          .lte('end_date', dateRange.targetEnd),
        supabase
          .from('stage_logs')
          .select('job_card_id')
          .gte('start_date', dateRange.targetStart)
          .lte('start_date', dateRange.targetEnd),
        supabase.from('process_targets').select('*').order('stage_index', { ascending: true }),
      ]);

      setQcMetrics(metricsRes);
      setLatestQCRecords((registersRes?.qcRecords || []).slice(0, 8));
      setRunningTimers((timersRes.data || []) as RunningTimerRow[]);
      const completedRows = (completedRes.data || []) as CompletedStageRow[];
      setCompletedStages(completedRows);

      const rangeIds = new Set<string>();
      completedRows.forEach((r) => {
        if (r.job_card_id) rangeIds.add(r.job_card_id);
      });
      (startedRes.data || []).forEach((r: { job_card_id?: string }) => {
        if (r.job_card_id) rangeIds.add(r.job_card_id);
      });
      const todayStr = toISODate(new Date());
      if (dateRange.targetStart <= todayStr && dateRange.targetEnd >= todayStr) {
        (timersRes.data || []).forEach((r: { job_card_id?: string }) => {
          if (r.job_card_id) rangeIds.add(r.job_card_id);
        });
      }
      setActiveJobCardIdsInRange(rangeIds);

      if (!targetsRes.error && targetsRes.data && targetsRes.data.length > 0) {
        const map: Record<number, number> = getDefaultTargets();
        let latestUpdater = 'Production';
        (targetsRes.data as ProcessTargetRow[]).forEach((row) => {
          map[row.stage_index] = Number(row.daily_target) || 0;
          if (row.updated_by) latestUpdater = row.updated_by;
        });
        setProcessTargets(map);
        setTargetsUpdatedBy(latestUpdater);
      }
    } catch (err) {
      console.error('MasterDashboardView telemetry error:', err);
    }
  }, [dateRange]);

  useEffect(() => {
    loadMasterTelemetry();
    const interval = setInterval(loadMasterTelemetry, timeMode === 'live' ? 5000 : 15000);
    return () => clearInterval(interval);
  }, [loadMasterTelemetry, timeMode]);

  const handleManualRefresh = async () => {
    setIsRefreshing(true);
    try {
      await Promise.all([loadMasterTelemetry(), onRefreshAll ? onRefreshAll() : Promise.resolve()]);
    } finally {
      setIsRefreshing(false);
    }
  };

  const handleSaveTargets = async () => {
    setIsSavingTargets(true);
    try {
      const updater = currentUser?.full_name || currentUser?.username || 'Production';
      const rows = PRODUCTION_STAGES.map((st, idx) => ({
        stage_index: idx,
        stage_name: st.name,
        daily_target: Math.max(0, Number(draftTargets[idx] ?? 5)),
        updated_by: updater,
        updated_at: new Date().toISOString(),
      }));

      const { error } = await supabase.from('process_targets').upsert(rows, { onConflict: 'stage_index' });
      if (error) throw error;

      setProcessTargets(draftTargets);
      setTargetsUpdatedBy(updater);
      setIsTargetModalOpen(false);
    } catch (err) {
      console.error('Failed to save process targets to Supabase:', err);
      alert('Failed to save targets to Supabase. Please check your connection.');
    } finally {
      setIsSavingTargets(false);
    }
  };

  const scopedJobCards = useMemo(() => {
    if (timeMode === 'live') return jobCards;
    const start = dateRange.start || '';
    const end = dateRange.end || '';
    const inWindow = (raw?: string | null) => {
      const d = (raw || '').slice(0, 10);
      if (!d) return false;
      if (start && d < start) return false;
      if (end && d > end) return false;
      return true;
    };
    return jobCards.filter((jc) => {
      if (activeJobCardIdsInRange.has(jc.id)) return true;
      return (
        inWindow(jc.date) ||
        inWindow(jc.production_start_date) ||
        inWindow(jc.production_end_date) ||
        inWindow(jc.updated_at) ||
        inWindow(jc.created_at)
      );
    });
  }, [jobCards, timeMode, dateRange, activeJobCardIdsInRange]);

  const prodStats = useMemo(() => {
    const activeFloor = scopedJobCards.filter((j) => j.status !== 'completed' && j.status !== 'dispatched');
    const delayed = activeFloor.filter((j) => j.status === 'delayed');
    const fgReady = scopedJobCards.filter((j) => j.status === 'completed');
    const dispatched = scopedJobCards.filter((j) => j.status === 'dispatched');
    const totalLotQty = scopedJobCards.reduce((acc, j) => acc + (Number(j.lot_qty) || 1), 0);

    const activeTimerIds = new Set(runningTimers.filter((t) => !t.is_timer_paused).map((t) => t.job_card_id));
    const pausedTimerIds = new Set(runningTimers.filter((t) => t.is_timer_paused).map((t) => t.job_card_id));

    const runningActiveCount = activeFloor.filter((j) => activeTimerIds.has(j.id)).length;
    const pausedActiveCount = activeFloor.filter((j) => pausedTimerIds.has(j.id)).length;

    const lineNames = new Set<string>(assemblyLines.map((l) => l.name));
    scopedJobCards.forEach((j) => {
      const ln = j.assemblyLine || j.assembly_line;
      if (ln) lineNames.add(ln);
    });

    const lineFeeders = Array.from(lineNames).map((lineName) => {
      const inLine = scopedJobCards.filter((j) => (j.assemblyLine || j.assembly_line) === lineName);
      const activeInLine = inLine.filter((j) => j.status !== 'completed' && j.status !== 'dispatched');
      const delayedInLine = activeInLine.filter((j) => j.status === 'delayed');
      const runningInLine = activeInLine.filter((j) => activeTimerIds.has(j.id));
      return {
        name: lineName,
        total: inLine.length,
        active: activeInLine.length,
        delayed: delayedInLine.length,
        running: runningInLine.length,
      };
    });

    return {
      totalPanels: scopedJobCards.length,
      totalLotQty,
      activeFloor,
      delayed,
      fgReady,
      dispatched,
      runningActiveCount,
      pausedActiveCount,
      activeTimerIds,
      lineFeeders,
    };
  }, [scopedJobCards, assemblyLines, runningTimers]);

  const processTargetRows = useMemo(() => {
    const activeFloorAll = jobCards.filter((j) => j.status !== 'completed' && j.status !== 'dispatched');
    let totalTarget = 0;
    let totalActual = 0;

    const rows = PRODUCTION_STAGES.map((st, idx) => {
      const daily = Math.max(0, Number(processTargets[idx] ?? 5));
      const target = daily * dateRange.daysCount;
      const actual = completedStages.filter((cs) => cs.stage_index === idx).length;
      const wip = activeFloorAll.filter((j) => j.current_stage_idx === idx).length;
      const pct = target > 0 ? Math.min(100, Math.round((actual / target) * 100)) : actual > 0 ? 100 : 0;

      totalTarget += target;
      totalActual += actual;

      return { idx, name: st.name, daily, target, actual, wip, pct };
    });

    const overallPct = totalTarget > 0 ? Math.round((totalActual / totalTarget) * 100) : 0;
    return { rows, totalTarget, totalActual, overallPct };
  }, [jobCards, processTargets, dateRange.daysCount, completedStages]);

  const qcReadyPanels = useMemo(() => {
    return jobCards.filter(
      (c) => c.current_stage_idx >= 7 && c.status !== 'dispatched' && !acceptedFinalSet.has(c.job_card_no)
    );
  }, [jobCards, acceptedFinalSet]);

  const qcStats = useMemo(() => {
    const totalInspected = qcMetrics?.totalQCItems || 0;
    const totalDefects = qcMetrics?.totalDefects || 0;
    const passRate = qcMetrics?.passRate ?? 100;
    const defectRate = qcMetrics?.defectRate ?? 0;
    const verifiedOK = qcMetrics?.verifiedOKCount || 0;
    const pendingDefects = qcMetrics?.pendingDefectsCount || 0;
    const sentToQCRecheck = activeQCAlerts.filter((a) => a.floor_status === 'sent_to_qc').length;

    return {
      totalInspected,
      totalDefects,
      passRate,
      defectRate,
      verifiedOK,
      pendingDefects,
      sentToQCRecheck,
    };
  }, [qcMetrics, activeQCAlerts]);

  // Industrial Switchgear Panel Enclosure Styling
  const panelBox = isDark
    ? 'bg-slate-900/90 backdrop-blur-xl border-2 border-slate-700/90 text-slate-100 shadow-2xl'
    : 'bg-slate-50/95 backdrop-blur-xl border-2 border-slate-300 text-slate-900 shadow-md';

  const meterReadout = isDark
    ? 'bg-slate-950/90 border border-slate-700 text-slate-100'
    : 'bg-white border border-slate-300 text-slate-900 shadow-inner';

  return (
    <div
      ref={containerRef}
      style={{
        backgroundImage: isDark
          ? 'radial-gradient(circle at 1px 1px, rgba(148,163,184,0.12) 1px, transparent 0)'
          : 'radial-gradient(circle at 1px 1px, rgba(100,116,139,0.14) 1px, transparent 0)',
        backgroundSize: '20px 20px',
      }}
      className={`w-full max-w-full px-3 sm:px-4 lg:px-5 py-2.5 sm:py-3 pb-24 lg:pb-4 overflow-x-hidden flex flex-col gap-2 ${
        isFullscreen
          ? isDark
            ? 'min-h-screen overflow-y-auto bg-slate-950'
            : 'min-h-screen overflow-y-auto bg-slate-200'
          : 'min-h-[calc(100vh-4.25rem)]'
      }`}
    >
      {/* ==================== TOP SWITCHGEAR CONTROL & DATE BAR ==================== */}
      <div className={`rounded-xl p-2.5 sm:p-3 flex flex-col xl:flex-row xl:items-center justify-between gap-2 relative shrink-0 ${panelBox}`}>
        <div className="flex items-center justify-between sm:justify-start gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-slate-950 border-2 border-amber-500/60 flex items-center justify-center shadow-md shrink-0">
              <Power className="w-5 h-5 text-emerald-400 animate-pulse" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-sm sm:text-lg font-black tracking-wider uppercase font-mono">
                  SYNCHRO ELECTRICAL LIVE DASHBOARD
                </h1>
                <span
                  className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md text-[10px] font-black font-mono border ${
                    timeMode === 'live'
                      ? 'bg-emerald-500/20 text-emerald-500 border-emerald-500/40'
                      : 'bg-blue-500/20 text-blue-500 border-blue-500/40'
                  }`}
                >
                  <span className={`w-2 h-2 rounded-full ${timeMode === 'live' ? 'bg-emerald-500 animate-ping' : 'bg-blue-500'}`} />
                  {timeMode === 'live' ? 'LIVE PLANT STATUS' : 'DATE FILTERED'}
                </span>
              </div>
              <p className="text-[11px] text-slate-500 font-mono font-semibold">
                {dateRange.label} • SUPABASE REALTIME SYNCED
              </p>
            </div>
          </div>

          {/* Digital Meter Clock */}
          <div className={`hidden sm:flex flex-col items-end px-3 py-1.5 rounded-lg ${meterReadout}`}>
            <span className="font-mono text-sm sm:text-base font-black tracking-widest text-emerald-500">
              {formatISTTime(now)}
            </span>
            <span className="text-[10px] font-mono font-bold text-slate-500">
              {formatDisplayDate(toISODate(now))}
            </span>
          </div>
        </div>

        {/* Display Mode Selector + TV Fullscreen */}
        <div className="flex flex-wrap items-center gap-2">
          <div className={`flex flex-wrap items-center p-1 rounded-xl gap-1 ${meterReadout}`}>
            {(
              [
                { id: 'live', label: 'LIVE', icon: Radio },
                { id: 'today', label: 'Today', icon: Clock },
                { id: 'week', label: 'Week', icon: Calendar },
                { id: 'month', label: 'Month', icon: Calendar },
                { id: 'custom', label: 'Dates', icon: Calendar },
              ] as const
            ).map((opt) => {
              const Icon = opt.icon;
              const active = timeMode === opt.id;
              return (
                <button
                  key={opt.id}
                  onClick={() => setTimeMode(opt.id)}
                  className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold font-mono flex items-center gap-1 transition whitespace-nowrap ${
                    active
                      ? opt.id === 'live'
                        ? 'bg-emerald-600 text-white shadow-sm'
                        : 'bg-blue-600 text-white shadow-sm'
                      : 'text-slate-500 hover:text-blue-600'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{opt.label}</span>
                </button>
              );
            })}
          </div>

          {timeMode === 'custom' && (
            <div className="flex items-center gap-1.5">
              <input
                type="date"
                value={customStart}
                onChange={(e) => setCustomStart(e.target.value)}
                className={`px-2 py-1.5 rounded-lg text-xs font-mono font-bold ${meterReadout}`}
              />
              <span className="text-xs font-bold text-slate-400">→</span>
              <input
                type="date"
                value={customEnd}
                onChange={(e) => setCustomEnd(e.target.value)}
                className={`px-2 py-1.5 rounded-lg text-xs font-mono font-bold ${meterReadout}`}
              />
            </div>
          )}

          <button
            onClick={handleManualRefresh}
            className={`p-2 rounded-lg transition ${meterReadout} hover:border-blue-500`}
            title="Sync All Systems"
          >
            <RefreshCw className={`w-4 h-4 ${isRefreshing ? 'animate-spin text-blue-500' : ''}`} />
          </button>

          <button
            onClick={toggleFullscreen}
            className="px-3 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-mono font-bold flex items-center gap-1.5 border border-slate-700 shadow-sm transition whitespace-nowrap"
            title="Toggle MD Office / Shop Floor Fullscreen TV Mode"
          >
            {isFullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
            <span className="hidden sm:inline">{isFullscreen ? 'EXIT TV' : 'TV DISPLAY'}</span>
          </button>
        </div>
      </div>

      {/* ==================== TOP CONTINUOUS GLOWING LED BUSBAR RAIL ==================== */}
      <div className="hidden lg:block pointer-events-none shrink-0">
        <svg className="w-full h-8 block" viewBox="0 0 1200 56" preserveAspectRatio="none">
          <defs>
            <filter id="ledGlowTop" x="-20%" y="-60%" width="140%" height="220%">
              <feGaussianBlur stdDeviation="3.5" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
            {/* Continuous sweeping LED gradient: Center -> Left (Amber/Blue) */}
            <linearGradient id="ledLeftFlow" gradientUnits="userSpaceOnUse" x1="600" y1="0" x2="190" y2="0">
              <stop offset="0%" stopColor="#3b82f6" />
              <stop offset="35%" stopColor="#f59e0b" />
              <stop offset="50%" stopColor="#fef08a" />
              <stop offset="65%" stopColor="#f59e0b" />
              <stop offset="100%" stopColor="#d97706" />
              <animate attributeName="x1" values="750;190;750" dur="2.6s" repeatCount="indefinite" />
              <animate attributeName="x2" values="350;-150;350" dur="2.6s" repeatCount="indefinite" />
            </linearGradient>
            {/* Continuous sweeping LED gradient: Center -> Right (Cyan/Emerald) */}
            <linearGradient id="ledRightFlow" gradientUnits="userSpaceOnUse" x1="600" y1="0" x2="1010" y2="0">
              <stop offset="0%" stopColor="#3b82f6" />
              <stop offset="35%" stopColor="#06b6d4" />
              <stop offset="50%" stopColor="#a5f3fc" />
              <stop offset="65%" stopColor="#06b6d4" />
              <stop offset="100%" stopColor="#10b981" />
              <animate attributeName="x1" values="450;1010;450" dur="2.6s" repeatCount="indefinite" />
              <animate attributeName="x2" values="850;1350;850" dur="2.6s" repeatCount="indefinite" />
            </linearGradient>
            {/* Continuous vertical LED pulse */}
            <linearGradient id="ledCenterVert" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2="56">
              <stop offset="0%" stopColor="#2563eb" />
              <stop offset="50%" stopColor="#93c5fd" />
              <stop offset="100%" stopColor="#2563eb" />
              <animate attributeName="y1" values="-40;56;-40" dur="2s" repeatCount="indefinite" />
              <animate attributeName="y2" values="16;112;16" dur="2s" repeatCount="indefinite" />
            </linearGradient>
          </defs>

          {/* Soft LED Neon Outer Aura */}
          <path d="M 190 56 L 190 28 L 1010 28 L 1010 56" stroke={isDark ? 'rgba(59,130,246,0.22)' : 'rgba(37,99,235,0.14)'} strokeWidth="10" fill="none" strokeLinecap="round" strokeLinejoin="round" />

          {/* Continuous Glowing LED Tubes */}
          <line x1="600" y1="0" x2="600" y2="56" stroke="url(#ledCenterVert)" strokeWidth="4.5" filter="url(#ledGlowTop)" />
          <path d="M 600 28 L 190 28 L 190 56" stroke="url(#ledLeftFlow)" strokeWidth="4.5" fill="none" strokeLinejoin="round" filter="url(#ledGlowTop)" />
          <path d="M 600 28 L 1010 28 L 1010 56" stroke="url(#ledRightFlow)" strokeWidth="4.5" fill="none" strokeLinejoin="round" filter="url(#ledGlowTop)" />
        </svg>
      </div>

      {/* ==================== 3-COLUMN ELECTRICAL PANEL MIMIC GRID ==================== */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-2.5 items-stretch relative mt-1 lg:mt-0">
        {/* ================= LEFT PANEL: PRODUCTION BUS ================= */}
        <div className="lg:col-span-4 flex flex-col gap-1.5 order-2 lg:order-1 relative">
          <div className={`rounded-2xl p-3 relative overflow-hidden flex-1 flex flex-col justify-between ${panelBox}`}>
            <div className="absolute top-0 left-0 right-0 h-1.5 bg-gradient-to-r from-red-500 via-amber-500 to-blue-600" />
            <div>
              <div className="flex items-center justify-between pt-0.5">
                <div className="flex items-center gap-2">
                  <span className="w-7 h-7 rounded-lg bg-amber-500/20 border border-amber-500/40 flex items-center justify-center text-amber-500">
                    <Zap className="w-4 h-4" />
                  </span>
                  <div>
                    <span className="text-[9px] font-mono font-black uppercase tracking-widest text-amber-500 block">
                      PRODUCTION DEPARTMENT
                    </span>
                    <h2 className="text-xs sm:text-sm font-extrabold">Assembly &amp; Dispatch Feeders</h2>
                  </div>
                </div>
                <button
                  onClick={() => onNavigateTab('assembly-lines')}
                  className="text-[11px] font-mono font-bold text-blue-500 hover:underline flex items-center gap-0.5"
                >
                  LINES <ArrowRight className="w-3 h-3" />
                </button>
              </div>

              {/* 4 Digital Meter Readouts */}
              <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-2 gap-2 mt-3">
                <div className={`p-2.5 rounded-xl ${meterReadout}`}>
                  <span className="text-[9px] font-mono font-bold text-slate-500 uppercase block">ACTIVE FLOOR</span>
                  <span className="text-xl font-mono font-black text-blue-500">{prodStats.activeFloor.length}</span>
                  <span className="text-[10px] font-mono text-emerald-500 font-bold block">
                    {prodStats.runningActiveCount} RUNNING
                  </span>
                </div>
                <div className={`p-2.5 rounded-xl ${meterReadout}`}>
                  <span className="text-[9px] font-mono font-bold text-slate-500 uppercase block">DELAYED / HOLD</span>
                  <span className={`text-xl font-mono font-black ${prodStats.delayed.length > 0 ? 'text-rose-500' : 'text-emerald-500'}`}>
                    {prodStats.delayed.length}
                  </span>
                  <span className="text-[10px] font-mono text-slate-500 font-bold block">
                    {prodStats.pausedActiveCount} PAUSED
                  </span>
                </div>
                <div
                  onClick={() => onNavigateTab('fg-line')}
                  className={`p-2.5 rounded-xl cursor-pointer hover:border-emerald-500 transition ${meterReadout}`}
                >
                  <span className="text-[9px] font-mono font-bold text-slate-500 uppercase block">FG LINE READY</span>
                  <span className="text-xl font-mono font-black text-emerald-500">{prodStats.fgReady.length}</span>
                  <span className="text-[10px] font-mono text-slate-500 font-bold block">READY DISPATCH</span>
                </div>
                <div
                  onClick={() => onNavigateTab('dispatched-panels')}
                  className={`p-2.5 rounded-xl cursor-pointer hover:border-indigo-500 transition ${meterReadout}`}
                >
                  <span className="text-[9px] font-mono font-bold text-slate-500 uppercase block">DISPATCHED</span>
                  <span className="text-xl font-mono font-black text-indigo-500">{prodStats.dispatched.length}</span>
                  <span className="text-[10px] font-mono text-slate-500 font-bold block">
                    {prodStats.totalLotQty} TOTAL QTY
                  </span>
                </div>
              </div>
            </div>

            {/* Assembly Lines Overview */}
            <div className="mt-3 pt-3 border-t border-slate-300/60">
              <div className="flex items-center justify-between mb-2">
                <div className="flex items-center gap-1.5">
                  <Layers className="w-3.5 h-3.5 text-amber-500" />
                  <h3 className="text-[11px] font-mono font-black uppercase tracking-wider">Assembly Lines</h3>
                </div>
                <span className="text-[10px] font-mono font-bold text-slate-500">{prodStats.lineFeeders.length} LINES</span>
              </div>
              <div className="space-y-1 max-h-[120px] lg:overflow-y-auto pr-0.5">
                {prodStats.lineFeeders.map((line) => {
                  const pct = line.total > 0 ? Math.round((line.active / Math.max(prodStats.activeFloor.length, 1)) * 100) : 0;
                  return (
                    <div
                      key={line.name}
                      onClick={() => onNavigateTab('assembly-lines')}
                      className={`p-2 rounded-lg cursor-pointer hover:border-blue-500 transition ${meterReadout}`}
                    >
                      <div className="flex items-center justify-between text-xs mb-1">
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                              line.delayed > 0
                                ? 'bg-rose-500 animate-pulse'
                                : line.running > 0
                                ? 'bg-emerald-500 animate-pulse'
                                : 'bg-blue-500'
                            }`}
                          />
                          <span className="font-bold font-mono truncate">{line.name}</span>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0 font-mono text-[10px]">
                          {line.running > 0 && (
                            <span className="px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-500 font-black">
                              {line.running} ON
                            </span>
                          )}
                          {line.delayed > 0 && (
                            <span className="px-1.5 py-0.5 rounded bg-rose-500/20 text-rose-500 font-black">
                              {line.delayed} DELAYED
                            </span>
                          )}
                          <span className="font-black text-blue-500">{line.active}</span>
                        </div>
                      </div>
                      <div className="w-full h-1.5 rounded-full bg-slate-300/40 overflow-hidden">
                        <div
                          className={`h-full rounded-full ${line.delayed > 0 ? 'bg-rose-500' : 'bg-gradient-to-r from-amber-500 to-blue-600'}`}
                          style={{ width: `${Math.min(100, Math.max(8, pct))}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>

        {/* ================= CENTER PANEL: SYNCHRO MAIN INCOMER & MASTER BUS ================= */}
        <div className="lg:col-span-4 flex flex-col gap-1.5 order-1 lg:order-2 relative">
          <div className={`rounded-2xl border-2 border-blue-500/60 p-3 sm:p-4 flex flex-col items-center justify-evenly text-center relative overflow-hidden flex-1 ${panelBox}`}>
            {/* Internal Continuous LED Conduits */}
            <svg className="hidden lg:block absolute inset-0 w-full h-full pointer-events-none opacity-65" viewBox="0 0 400 340" preserveAspectRatio="none">
              <defs>
                <filter id="hubLedGlow" x="-30%" y="-30%" width="160%" height="160%">
                  <feGaussianBlur stdDeviation="3.5" result="blur" />
                  <feMerge>
                    <feMergeNode in="blur" />
                    <feMergeNode in="SourceGraphic" />
                  </feMerge>
                </filter>
                <linearGradient id="hubLedLeft" x1="120" y1="0" x2="0" y2="0" gradientUnits="userSpaceOnUse">
                  <stop offset="0%" stopColor="#f59e0b" />
                  <stop offset="50%" stopColor="#fef08a" />
                  <stop offset="100%" stopColor="#f59e0b" />
                  <animate attributeName="x1" values="160;0;160" dur="2s" repeatCount="indefinite" />
                  <animate attributeName="x2" values="80;-80;80" dur="2s" repeatCount="indefinite" />
                </linearGradient>
                <linearGradient id="hubLedRight" x1="280" y1="0" x2="400" y2="0" gradientUnits="userSpaceOnUse">
                  <stop offset="0%" stopColor="#06b6d4" />
                  <stop offset="50%" stopColor="#a5f3fc" />
                  <stop offset="100%" stopColor="#06b6d4" />
                  <animate attributeName="x1" values="240;400;240" dur="2s" repeatCount="indefinite" />
                  <animate attributeName="x2" values="320;480;320" dur="2s" repeatCount="indefinite" />
                </linearGradient>
              </defs>
              <line x1="0" y1="170" x2="120" y2="170" stroke="url(#hubLedLeft)" strokeWidth="4" filter="url(#hubLedGlow)" />
              <line x1="400" y1="170" x2="280" y2="170" stroke="url(#hubLedRight)" strokeWidth="4" filter="url(#hubLedGlow)" />
              <line x1="200" y1="270" x2="200" y2="340" stroke="#10b981" strokeWidth="4.5" filter="url(#hubLedGlow)" />
            </svg>

            {/* Live Status Indicator LEDs */}
            <div className="flex items-center gap-2 mb-3 relative z-10">
              <span className="flex items-center gap-1 px-2 py-0.5 rounded bg-amber-500/15 border border-amber-500/40 text-[9px] font-mono font-black text-amber-600">
                <span className="w-2 h-2 rounded-full bg-amber-500 animate-pulse" /> PROD
              </span>
              <span className="flex items-center gap-1 px-2 py-0.5 rounded bg-cyan-500/15 border border-cyan-500/40 text-[9px] font-mono font-black text-cyan-600">
                <span className="w-2 h-2 rounded-full bg-cyan-500 animate-pulse" /> QC
              </span>
              <span className="flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-500/15 border border-emerald-500/40 text-[9px] font-mono font-black text-emerald-600">
                <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" /> LIVE
              </span>
            </div>

            {/* Center Synchro Logo Switchgear Bezel */}
            <div className="relative z-10 w-16 h-16 sm:w-20 sm:h-20 rounded-2xl bg-white p-2 shadow-xl border-4 border-slate-700 flex items-center justify-center mb-2">
              <div className="absolute -inset-2 rounded-3xl border-2 border-dashed border-blue-500/50 animate-pulse pointer-events-none" />
              <Image
                src="/synchro-logo.png"
                alt="Synchro Electricals"
                width={72}
                height={72}
                className="object-contain"
                priority
              />
            </div>

            <h2 className="text-sm sm:text-base font-black tracking-wider font-mono uppercase relative z-10">
              SYNCHRO ELECTRICALS
            </h2>
            <p className="text-[10px] text-slate-500 font-mono font-bold relative z-10">
              PRODUCTION &amp; QUALITY CONTROL HUB
            </p>

            {/* 4 Digital Panel Meters */}
            <div className="grid grid-cols-2 gap-1.5 w-full mt-2.5 relative z-10">
              <div className={`p-2.5 rounded-xl ${meterReadout}`}>
                <span className="text-[9px] font-mono font-bold uppercase text-slate-500 block">TOTAL PANELS</span>
                <span className="text-lg font-mono font-black text-blue-500">{prodStats.totalPanels}</span>
              </div>
              <div className={`p-2.5 rounded-xl ${meterReadout}`}>
                <span className="text-[9px] font-mono font-bold uppercase text-slate-500 block">TARGET ACHV</span>
                <span className={`text-lg font-mono font-black ${processTargetRows.overallPct >= 80 ? 'text-emerald-500' : 'text-amber-500'}`}>
                  {processTargetRows.overallPct}%
                </span>
              </div>
              <div className={`p-2.5 rounded-xl ${meterReadout}`}>
                <span className="text-[9px] font-mono font-bold uppercase text-slate-500 block">QC PASS RATE</span>
                <span className="text-lg font-mono font-black text-emerald-500">{qcStats.passRate}%</span>
              </div>
              <div className={`p-2.5 rounded-xl ${meterReadout}`}>
                <span className="text-[9px] font-mono font-bold uppercase text-slate-500 block">ACTIVE ALERTS</span>
                <span
                  className={`text-lg font-mono font-black ${
                    activeQCAlerts.length + prodStats.delayed.length > 0 ? 'text-rose-500' : 'text-emerald-500'
                  }`}
                >
                  {activeQCAlerts.length + prodStats.delayed.length}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* ================= RIGHT PANEL: QUALITY & INTERLOCK BUS ================= */}
        <div className="lg:col-span-4 flex flex-col gap-1.5 order-3 relative">
          <div className={`rounded-2xl p-3 relative overflow-hidden flex-1 flex flex-col justify-between ${panelBox}`}>
            <div className="absolute top-0 left-0 right-0 h-1.5 bg-gradient-to-r from-cyan-500 via-violet-500 to-rose-500" />
            <div>
              <div className="flex items-center justify-between pt-0.5">
                <div className="flex items-center gap-2">
                  <span className="w-7 h-7 rounded-lg bg-cyan-500/20 border border-cyan-500/40 flex items-center justify-center text-cyan-500">
                    <Microscope className="w-4 h-4" />
                  </span>
                  <div>
                    <span className="text-[9px] font-mono font-black uppercase tracking-widest text-cyan-500 block">
                      QUALITY DEPARTMENT
                    </span>
                    <h2 className="text-xs sm:text-sm font-extrabold">QC Protection &amp; Interlocks</h2>
                  </div>
                </div>
                <button
                  onClick={() => onNavigateTab('qc-management')}
                  className="text-[11px] font-mono font-bold text-cyan-500 hover:underline flex items-center gap-0.5"
                >
                  QC <ArrowRight className="w-3 h-3" />
                </button>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-2 gap-2 mt-3">
                <div className={`p-2.5 rounded-xl ${meterReadout}`}>
                  <span className="text-[9px] font-mono font-bold text-slate-500 uppercase block">QC INSPECTED</span>
                  <span className="text-xl font-mono font-black text-cyan-500">{qcStats.totalInspected}</span>
                  <span className="text-[10px] font-mono text-slate-500 font-bold block">
                    {qcMetrics?.logs.length || 0} LOGS
                  </span>
                </div>
                <div className={`p-2.5 rounded-xl ${meterReadout}`}>
                  <span className="text-[9px] font-mono font-bold text-slate-500 uppercase block">PASS / DEFECT</span>
                  <span className="text-xl font-mono font-black text-emerald-500">{qcStats.passRate}%</span>
                  <span className="text-[10px] font-mono text-rose-500 font-bold block">
                    {qcStats.totalDefects} DEF ({qcStats.defectRate}%)
                  </span>
                </div>
                <div
                  onClick={() => onNavigateTab('qc-management')}
                  className={`p-2.5 rounded-xl cursor-pointer hover:border-amber-500 transition ${meterReadout}`}
                >
                  <span className="text-[9px] font-mono font-bold text-slate-500 uppercase block">QC READY</span>
                  <span className="text-xl font-mono font-black text-amber-500">{qcReadyPanels.length}</span>
                  <span className="text-[10px] font-mono text-slate-500 font-bold block">AWAIT F-QC-04</span>
                </div>
                <div
                  onClick={() => onNavigateTab('rework-register')}
                  className={`p-2.5 rounded-xl cursor-pointer hover:border-rose-500 transition ${meterReadout}`}
                >
                  <span className="text-[9px] font-mono font-bold text-slate-500 uppercase block">QC ALERTS</span>
                  <span className={`text-xl font-mono font-black ${activeQCAlerts.length > 0 ? 'text-rose-500' : 'text-emerald-500'}`}>
                    {activeQCAlerts.length}
                  </span>
                  <span className="text-[10px] font-mono text-slate-500 font-bold block">
                    {qcStats.sentToQCRecheck} RE-CHECK
                  </span>
                </div>
              </div>
            </div>

            {/* Interlock Relays */}
            <div className="mt-3 pt-3 border-t border-slate-300/60 space-y-2.5">
              <div>
                <div className="flex items-center justify-between mb-1">
                  <div className="flex items-center gap-1.5">
                    <Bell className="w-3.5 h-3.5 text-amber-500" />
                    <h3 className="text-[11px] font-mono font-black uppercase tracking-wider">Final QC Ready Queue</h3>
                  </div>
                  <span className="text-[10px] font-mono font-bold text-amber-500">{qcReadyPanels.length} QUEUED</span>
                </div>
                {qcReadyPanels.length === 0 ? (
                  <p className={`text-[11px] font-mono p-2 rounded-lg text-center text-slate-500 ${meterReadout}`}>
                    ALL LABELED PANELS CLEARED
                  </p>
                ) : (
                  <div className="space-y-1">
                    {qcReadyPanels.slice(0, 2).map((jc) => (
                      <div
                        key={jc.id}
                        onClick={() => (onOpenPanelWizard ? onOpenPanelWizard(jc.job_card_no) : onNavigateTab('qc-management'))}
                        className={`px-2.5 py-1.5 rounded-lg flex items-center justify-between gap-2 cursor-pointer hover:border-amber-500 transition text-xs ${meterReadout}`}
                      >
                        <div className="min-w-0 font-mono">
                          <span className="font-bold text-blue-500">{jc.job_card_no}</span>
                          <span className="text-slate-500 ml-1.5 truncate">{jc.product_name}</span>
                        </div>
                        <span className="px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-500 text-[9px] font-mono font-black shrink-0">
                          READY
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <div className="flex items-center gap-1.5">
                    <ShieldAlert className="w-3.5 h-3.5 text-rose-500" />
                    <h3 className="text-[11px] font-mono font-black uppercase tracking-wider">QC Rework &amp; Alerts</h3>
                  </div>
                  <span className="text-[10px] font-mono font-bold text-slate-500">
                    {qcStats.verifiedOK} OK • {qcStats.pendingDefects} OPEN
                  </span>
                </div>
                {activeQCAlerts.length === 0 ? (
                  <div className={`p-2 rounded-lg text-[11px] font-mono flex items-center gap-2 text-emerald-500 font-bold ${meterReadout}`}>
                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                    <span>NO ACTIVE QC ALERTS</span>
                  </div>
                ) : (
                  <div className="space-y-1">
                    {activeQCAlerts.slice(0, 2).map((al) => (
                      <div
                        key={al.id}
                        onClick={() => onNavigateTab('rework-register')}
                        className={`px-2.5 py-1.5 rounded-lg flex items-center justify-between gap-2 cursor-pointer hover:border-rose-500 transition text-xs ${meterReadout}`}
                      >
                        <div className="min-w-0 font-mono">
                          <span className="font-bold text-rose-500">{al.job_card_no}</span>
                          <span className="text-slate-500 ml-1.5 truncate">{al.reason || al.item_name}</span>
                        </div>
                        <span
                          className={`px-1.5 py-0.5 rounded text-[9px] font-mono font-black shrink-0 ${
                            al.floor_status === 'sent_to_qc'
                              ? 'bg-blue-500/20 text-blue-500'
                              : 'bg-rose-500/20 text-rose-500'
                          }`}
                        >
                          {al.floor_status === 'sent_to_qc' ? 'RE-CHECK' : 'FIX NEEDED'}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* ==================== CONTINUOUS GLOWING LED -> PROCESS TARGET PANEL ==================== */}
      <div className="hidden lg:block pointer-events-none shrink-0">
        <svg className="w-full h-6 block" viewBox="0 0 1200 48" preserveAspectRatio="none">
          <defs>
            <filter id="ledGlowMid" x="-20%" y="-40%" width="140%" height="180%">
              <feGaussianBlur stdDeviation="3.2" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
            <linearGradient id="midLedLeft" gradientUnits="userSpaceOnUse" x1="190" y1="0" x2="600" y2="0">
              <stop offset="0%" stopColor="#f59e0b" />
              <stop offset="50%" stopColor="#fef08a" />
              <stop offset="100%" stopColor="#10b981" />
              <animate attributeName="x1" values="100;600;100" dur="2.4s" repeatCount="indefinite" />
              <animate attributeName="x2" values="380;880;380" dur="2.4s" repeatCount="indefinite" />
            </linearGradient>
            <linearGradient id="midLedRight" gradientUnits="userSpaceOnUse" x1="1010" y1="0" x2="600" y2="0">
              <stop offset="0%" stopColor="#06b6d4" />
              <stop offset="50%" stopColor="#a5f3fc" />
              <stop offset="100%" stopColor="#10b981" />
              <animate attributeName="x1" values="1100;600;1100" dur="2.4s" repeatCount="indefinite" />
              <animate attributeName="x2" values="820;320;820" dur="2.4s" repeatCount="indefinite" />
            </linearGradient>
          </defs>
          <path d="M 190 0 L 190 24 L 1010 24 L 1010 0" stroke={isDark ? 'rgba(16,185,129,0.22)' : 'rgba(16,185,129,0.14)'} strokeWidth="9" fill="none" strokeLinejoin="round" />
          <path d="M 190 0 L 190 24 L 600 24" stroke="url(#midLedLeft)" strokeWidth="4" fill="none" strokeLinejoin="round" filter="url(#ledGlowMid)" />
          <path d="M 1010 0 L 1010 24 L 600 24" stroke="url(#midLedRight)" strokeWidth="4" fill="none" strokeLinejoin="round" filter="url(#ledGlowMid)" />
          <line x1="600" y1="0" x2="600" y2="48" stroke="#10b981" strokeWidth="5" filter="url(#ledGlowMid)" />
        </svg>
      </div>

      {/* ==================== TARGET VS ACTUAL PRODUCTION (BY PROCESS) PANEL ==================== */}
      <div className={`rounded-2xl border-2 border-emerald-500/50 p-2.5 sm:p-3 relative overflow-hidden mt-2 lg:mt-0 shrink-0 ${panelBox}`}>
        <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-amber-500 via-emerald-500 to-cyan-500" />
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-2 pt-0.5">
          <div className="flex items-center gap-2.5">
            <span className="w-9 h-9 rounded-lg bg-emerald-500/20 border border-emerald-500/40 flex items-center justify-center text-emerald-500 shrink-0">
              <Target className="w-5 h-5" />
            </span>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="text-sm sm:text-base font-black font-mono uppercase tracking-tight">
                  TARGET VS ACTUAL PRODUCTION (BY PROCESS)
                </h3>
                <span className="px-2.5 py-0.5 rounded-md text-[10px] font-mono font-black bg-emerald-500/20 text-emerald-500 border border-emerald-500/40">
                  {processTargetRows.totalActual} / {processTargetRows.totalTarget} ({processTargetRows.overallPct}%)
                </span>
              </div>
              <p className="text-[11px] text-slate-500 font-mono">
                {dateRange.daysCount} day{dateRange.daysCount > 1 ? 's' : ''} window • Synced via Supabase (Last set by: {targetsUpdatedBy})
              </p>
            </div>
          </div>

          {canEditTargets && (
            <button
              onClick={() => {
                setDraftTargets({ ...processTargets });
                setIsTargetModalOpen(true);
              }}
              className="px-3.5 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-mono font-bold flex items-center gap-1.5 shadow-sm transition whitespace-nowrap self-start sm:self-auto"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>SET PROCESS TARGETS</span>
            </button>
          )}
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 xl:grid-cols-11 gap-1.5">
          {processTargetRows.rows.map((row) => {
            const statusColor =
              row.pct >= 100
                ? 'text-emerald-500 bg-emerald-500/15 border-emerald-500/40'
                : row.pct >= 60
                ? 'text-amber-500 bg-amber-500/15 border-amber-500/40'
                : 'text-rose-500 bg-rose-500/15 border-rose-500/40';
            const barColor =
              row.pct >= 100 ? 'bg-emerald-500' : row.pct >= 60 ? 'bg-amber-500' : 'bg-rose-500';

            return (
              <div key={row.idx} className={`p-2 rounded-lg space-y-1 ${meterReadout}`}>
                <div className="flex items-start justify-between gap-1">
                  <div className="min-w-0">
                    <span className="text-[8px] font-mono font-bold text-slate-500 uppercase block">
                      F{String(row.idx + 1).padStart(2, '0')}
                    </span>
                    <h4 className="text-[10px] font-extrabold truncate" title={row.name}>{row.name}</h4>
                  </div>
                  <span className={`px-1.5 py-0.2 rounded text-[9px] font-mono font-black border shrink-0 ${statusColor}`}>
                    {row.pct}%
                  </span>
                </div>

                <div className="flex items-baseline justify-between text-[10px] font-mono">
                  <div>
                    <span className="text-sm font-black text-blue-500">{row.actual}</span>
                    <span className="text-slate-400 font-bold">/{row.target}</span>
                  </div>
                  <span className="text-[9px] font-bold text-slate-500">{row.wip}W</span>
                </div>

                <div className="w-full h-1.5 rounded-full bg-slate-300/40 overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-500 ${barColor}`}
                    style={{ width: `${Math.min(100, Math.max(4, row.pct))}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* ==================== CONTINUOUS GLOWING LED -> BOTTOM TELEMETRY TABLES ==================== */}
      <div className="hidden lg:block pointer-events-none shrink-0">
        <svg className="w-full h-5 block" viewBox="0 0 1200 44" preserveAspectRatio="none">
          <defs>
            <filter id="ledGlowBot" x="-20%" y="-40%" width="140%" height="180%">
              <feGaussianBlur stdDeviation="3" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
            <linearGradient id="botLedLeft" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2="44">
              <stop offset="0%" stopColor="#d97706" />
              <stop offset="50%" stopColor="#fef08a" />
              <stop offset="100%" stopColor="#f59e0b" />
              <animate attributeName="y1" values="-30;44;-30" dur="1.8s" repeatCount="indefinite" />
              <animate attributeName="y2" values="14;88;14" dur="1.8s" repeatCount="indefinite" />
            </linearGradient>
            <linearGradient id="botLedRight" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2="44">
              <stop offset="0%" stopColor="#0891b2" />
              <stop offset="50%" stopColor="#a5f3fc" />
              <stop offset="100%" stopColor="#06b6d4" />
              <animate attributeName="y1" values="-30;44;-30" dur="1.8s" repeatCount="indefinite" />
              <animate attributeName="y2" values="14;88;14" dur="1.8s" repeatCount="indefinite" />
            </linearGradient>
          </defs>
          <line x1="300" y1="0" x2="300" y2="44" stroke="url(#botLedLeft)" strokeWidth="4.5" filter="url(#ledGlowBot)" />
          <line x1="900" y1="0" x2="900" y2="44" stroke="url(#botLedRight)" strokeWidth="4.5" filter="url(#ledGlowBot)" />
        </svg>
      </div>

      {/* ==================== BOTTOM LIVE SYSTEM FEED TABLES ==================== */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 mt-2 lg:mt-0 shrink-0">
        {/* Active Shop Floor Feed */}
        <div className={`rounded-2xl p-3 ${panelBox}`}>
          <div className="flex items-center justify-between mb-2">
            <div className="flex items-center gap-2">
              <Activity className="w-4 h-4 text-amber-500" />
              <h3 className="text-xs font-mono font-black uppercase tracking-wider">
                ACTIVE SHOP FLOOR FEED
              </h3>
            </div>
            <span className="text-[11px] font-mono font-black text-blue-500">{prodStats.activeFloor.length} LIVE</span>
          </div>

          <div className="space-y-1.5 max-h-[125px] overflow-y-auto pr-1">
            {prodStats.activeFloor.length === 0 ? (
              <p className="text-xs font-mono text-slate-500 py-6 text-center">NO ACTIVE FLOOR PANELS IN PERIOD</p>
            ) : (
              prodStats.activeFloor.slice(0, 8).map((jc) => {
                const isRunning = prodStats.activeTimerIds.has(jc.id);
                return (
                  <div
                    key={jc.id}
                    onClick={() => (onOpenPanelWizard ? onOpenPanelWizard(jc.job_card_no) : onNavigateTab('assembly-lines'))}
                    className={`p-2.5 rounded-xl flex items-center justify-between gap-2 cursor-pointer hover:border-blue-500 transition text-xs ${meterReadout}`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="font-mono font-black text-blue-500">{jc.job_card_no}</span>
                        <span className="font-bold truncate">{jc.product_name}</span>
                        {isRunning && (
                          <span className="px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-500 text-[9px] font-mono font-black">
                            RUNNING
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] font-mono text-slate-500 truncate">
                        {jc.assemblyLine || jc.assembly_line} • STG {(jc.current_stage_idx || 0) + 1}: {jc.current_stage}
                      </p>
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded text-[10px] font-mono font-black border shrink-0 ${
                        jc.status === 'delayed'
                          ? 'bg-rose-500/20 text-rose-500 border-rose-500/40'
                          : 'bg-blue-500/20 text-blue-500 border-blue-500/40'
                      }`}
                    >
                      {jc.status === 'delayed' ? 'DELAYED' : `QTY ${jc.lot_qty}`}
                    </span>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Latest QC Inspections Feed */}
        <div className={`rounded-2xl p-3 ${panelBox}`}>
          <div className="flex items-center justify-between mb-2">
            <div className="flex items-center gap-2">
              <Gauge className="w-4 h-4 text-cyan-500" />
              <h3 className="text-xs font-mono font-black uppercase tracking-wider">
                LATEST QC INSPECTIONS FEED
              </h3>
            </div>
            <span className="text-[11px] font-mono font-black text-cyan-500">{latestQCRecords.length} RECENT</span>
          </div>

          <div className="space-y-1.5 max-h-[125px] overflow-y-auto pr-1">
            {latestQCRecords.length === 0 ? (
              <p className="text-xs font-mono text-slate-500 py-6 text-center">NO QC RECORDS IN SELECTED PERIOD</p>
            ) : (
              latestQCRecords.map((q, idx) => (
                <div
                  key={q.id || idx}
                  onClick={() => onNavigateTab('qc-management')}
                  className={`p-2.5 rounded-xl flex items-center justify-between gap-2 cursor-pointer hover:border-cyan-500 transition text-xs ${meterReadout}`}
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="font-mono font-black text-cyan-500">
                        {q.serial_no || q.job_card_no || '—'}
                      </span>
                      <span className="font-bold truncate">{q.item_name}</span>
                    </div>
                    <p className="text-[11px] font-mono text-slate-500 truncate">
                      {formatDisplayDate(q.log_date)} • {q.stage} • {q.employee_name || 'QC'}
                    </p>
                  </div>
                  <span
                    className={`px-2.5 py-0.5 rounded text-[10px] font-mono font-black border shrink-0 ${
                      q.status === 'Accepted'
                        ? 'bg-emerald-500/20 text-emerald-500 border-emerald-500/40'
                        : q.status === 'Rework'
                        ? 'bg-amber-500/20 text-amber-500 border-amber-500/40'
                        : 'bg-rose-500/20 text-rose-500 border-rose-500/40'
                    }`}
                  >
                    {q.status.toUpperCase()}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* ==================== SET PROCESS TARGETS MODAL (SUPABASE SYNCED) ==================== */}
      {isTargetModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className={`w-full max-w-xl rounded-2xl shadow-2xl overflow-hidden ${panelBox}`}>
            <div className="p-4 sm:p-5 border-b border-slate-300/60 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Target className="w-5 h-5 text-blue-500" />
                <div>
                  <h3 className="text-sm sm:text-base font-black font-mono uppercase">Set Daily Process Targets</h3>
                  <p className="text-[11px] text-slate-500 font-mono">
                    Saved directly to Supabase • Syncs to MD Office TV &amp; Shop Floor
                  </p>
                </div>
              </div>
              <button
                onClick={() => setIsTargetModalOpen(false)}
                className="p-1.5 rounded-lg hover:bg-slate-200/50 transition"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 sm:p-5 space-y-3 max-h-[65vh] overflow-y-auto">
              <div className={`p-3 rounded-xl flex items-center justify-between gap-2 ${meterReadout}`}>
                <span className="text-xs font-mono font-bold">Quick Apply All Processes:</span>
                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    min={0}
                    value={bulkTargetValue}
                    onChange={(e) => setBulkTargetValue(e.target.value)}
                    className={`w-20 px-2.5 py-1 rounded-lg text-xs font-mono font-bold text-center ${meterReadout}`}
                  />
                  <button
                    onClick={() => {
                      const val = Math.max(0, Number(bulkTargetValue) || 0);
                      const next: Record<number, number> = {};
                      PRODUCTION_STAGES.forEach((_, idx) => {
                        next[idx] = val;
                      });
                      setDraftTargets(next);
                    }}
                    className="px-3 py-1 rounded-lg bg-slate-800 text-white text-xs font-mono font-bold hover:bg-slate-700 transition"
                  >
                    APPLY ALL
                  </button>
                </div>
              </div>

              <div className="space-y-2">
                {PRODUCTION_STAGES.map((st, idx) => (
                  <div
                    key={idx}
                    className={`p-2.5 rounded-xl flex items-center justify-between gap-3 ${meterReadout}`}
                  >
                    <div className="min-w-0">
                      <span className="text-[10px] font-mono font-bold text-slate-500 uppercase">
                        FEEDER {String(idx + 1).padStart(2, '0')}
                      </span>
                      <p className="text-xs font-bold truncate">{st.name}</p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <input
                        type="number"
                        min={0}
                        value={draftTargets[idx] ?? 5}
                        onChange={(e) =>
                          setDraftTargets((prev) => ({
                            ...prev,
                            [idx]: Math.max(0, Number(e.target.value) || 0),
                          }))
                        }
                        className={`w-20 px-2.5 py-1.5 rounded-lg text-xs font-mono font-black text-center ${meterReadout}`}
                      />
                      <span className="text-[10px] font-mono font-semibold text-slate-500">/ day</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="p-4 border-t border-slate-300/60 flex items-center justify-end gap-2">
              <button
                onClick={() => setIsTargetModalOpen(false)}
                className={`px-4 py-2 rounded-lg text-xs font-mono font-bold ${meterReadout}`}
              >
                CANCEL
              </button>
              <button
                onClick={handleSaveTargets}
                disabled={isSavingTargets}
                className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-xs font-mono font-bold flex items-center gap-1.5 shadow-sm transition"
              >
                <Save className="w-3.5 h-3.5" />
                <span>{isSavingTargets ? 'SAVING...' : 'SAVE TO SUPABASE'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

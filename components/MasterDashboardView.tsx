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
  AlertTriangle,
  Radio,
  ArrowRight,
  Cpu,
  Gauge,
  Target,
  SlidersHorizontal,
  X,
  Save,
} from 'lucide-react';
import { JobCard, AssemblyLine, PRODUCTION_STAGES, ReworkRecord, QCDashboardMetrics, QCRecord } from '@/types';
import { qcService } from '@/services/qcService';
import { supabase } from '@/lib/supabase/client';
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

const TARGETS_STORAGE_KEY = 'synchro_process_targets_v1';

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

  // Process Targets (set by Production according to process)
  const [processTargets, setProcessTargets] = useState<Record<number, number>>(() => {
    if (typeof window !== 'undefined') {
      try {
        const saved = localStorage.getItem(TARGETS_STORAGE_KEY);
        if (saved) {
          return { ...getDefaultTargets(), ...JSON.parse(saved) };
        }
      } catch {
        // ignore storage parse error
      }
    }
    return getDefaultTargets();
  });
  const [isTargetModalOpen, setIsTargetModalOpen] = useState(false);
  const [draftTargets, setDraftTargets] = useState<Record<number, number>>(processTargets);
  const [bulkTargetValue, setBulkTargetValue] = useState<string>('5');

  // Live clock tick every 1 second for MD Office / Shop Floor display
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  // Track fullscreen state
  useEffect(() => {
    const handleFsChange = () => {
      setIsFullscreen(!!document.fullscreenElement);
    };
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

  // Compute active date window for Production, QC & Target scaling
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
        label: 'LIVE REAL-TIME (TODAY TARGETS)',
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
        label: `TODAY • ${todayStr}`,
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
        label: `THIS WEEK • ${startStr} → ${todayStr}`,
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
        label: `THIS MONTH • ${startStr} → ${todayStr}`,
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
      label: `CUSTOM • ${s} → ${e}`,
    };
  }, [timeMode, customStart, customEnd]);

  // Fetch QC metrics, latest QC records, live running stage timers, and completed stages
  const loadMasterTelemetry = useCallback(async () => {
    try {
      const [metricsRes, registersRes, timersRes, completedRes] = await Promise.all([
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
      ]);
      setQcMetrics(metricsRes);
      setLatestQCRecords((registersRes?.qcRecords || []).slice(0, 8));
      setRunningTimers((timersRes.data || []) as RunningTimerRow[]);
      setCompletedStages((completedRes.data || []) as CompletedStageRow[]);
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

  const handleSaveTargets = () => {
    setProcessTargets(draftTargets);
    if (typeof window !== 'undefined') {
      try {
        localStorage.setItem(TARGETS_STORAGE_KEY, JSON.stringify(draftTargets));
      } catch {
        // ignore
      }
    }
    setIsTargetModalOpen(false);
  };

  // Filter Production Job Cards according to selected mode/date
  const scopedJobCards = useMemo(() => {
    if (timeMode === 'live') return jobCards;
    const start = dateRange.start || '';
    const end = dateRange.end || '';
    return jobCards.filter((jc) => {
      const d = (jc.date || jc.production_start_date || jc.created_at || '').slice(0, 10);
      if (!d) return false;
      if (start && d < start) return false;
      if (end && d > end) return false;
      return true;
    });
  }, [jobCards, timeMode, dateRange]);

  // Production Metrics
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

  // Target vs Actual Production by Process (Stage 1..11)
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

      return {
        idx,
        name: st.name,
        daily,
        target,
        actual,
        wip,
        pct,
      };
    });

    const overallPct = totalTarget > 0 ? Math.round((totalActual / totalTarget) * 100) : 0;
    return { rows, totalTarget, totalActual, overallPct };
  }, [jobCards, processTargets, dateRange.daysCount, completedStages]);

  // QC Ready Queue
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

    const pendingProdFix = activeQCAlerts.filter((a) => a.floor_status !== 'sent_to_qc').length;
    const sentToQCRecheck = activeQCAlerts.filter((a) => a.floor_status === 'sent_to_qc').length;

    return {
      totalInspected,
      totalDefects,
      passRate,
      defectRate,
      verifiedOK,
      pendingDefects,
      pendingProdFix,
      sentToQCRecheck,
    };
  }, [qcMetrics, activeQCAlerts]);

  const cardSurface = isDark
    ? 'bg-slate-900/75 backdrop-blur-xl border-white/15 text-slate-100 shadow-2xl'
    : 'bg-white/95 backdrop-blur-xl border-slate-200/90 text-slate-900 shadow-sm';

  const subSurface = isDark
    ? 'bg-slate-800/75 border-white/10 text-slate-200'
    : 'bg-slate-50/90 border-slate-200/80 text-slate-800';

  return (
    <div
      ref={containerRef}
      className={`w-full max-w-full px-3 sm:px-5 lg:px-7 py-4 sm:py-5 pb-24 md:pb-8 space-y-4 overflow-x-hidden ${
        isFullscreen
          ? isDark
            ? 'min-h-screen bg-slate-950 overflow-y-auto'
            : 'min-h-screen bg-slate-100 overflow-y-auto'
          : ''
      }`}
    >
      {/* ==================== TOP COMMAND & DATE DISPLAY BAR ==================== */}
      <div className={`rounded-2xl border p-3 sm:p-4 flex flex-col xl:flex-row xl:items-center justify-between gap-3 ${cardSurface}`}>
        <div className="flex items-center justify-between sm:justify-start gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-amber-500 via-blue-600 to-cyan-500 p-[2px] shadow-md shrink-0">
              <div className={`w-full h-full rounded-[10px] flex items-center justify-center ${isDark ? 'bg-slate-950' : 'bg-white'}`}>
                <Cpu className="w-5 h-5 text-blue-600" />
              </div>
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-sm sm:text-lg font-extrabold tracking-tight">
                  SYNCHRO MASTER BUSBAR DISPLAY
                </h1>
                <span
                  className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-extrabold border ${
                    timeMode === 'live'
                      ? 'bg-emerald-500/15 text-emerald-600 border-emerald-500/30'
                      : 'bg-blue-500/15 text-blue-600 border-blue-500/30'
                  }`}
                >
                  <span
                    className={`w-2 h-2 rounded-full ${
                      timeMode === 'live' ? 'bg-emerald-500 animate-ping' : 'bg-blue-500'
                    }`}
                  />
                  {timeMode === 'live' ? 'LIVE POWER FLOW' : 'DATE FILTERED'}
                </span>
              </div>
              <p className="text-[11px] text-slate-500 font-medium">
                {dateRange.label} • Unified Power System &amp; Control System Bus
              </p>
            </div>
          </div>

          <div className={`hidden sm:flex flex-col items-end px-3 py-1.5 rounded-xl border ${subSurface}`}>
            <span className="font-mono text-sm sm:text-base font-extrabold tracking-wider text-blue-600">
              {now.toLocaleTimeString('en-IN', { hour12: false })}
            </span>
            <span className="text-[10px] font-semibold text-slate-500">
              {now.toLocaleDateString('en-IN', { weekday: 'short', day: '2-digit', month: 'short', year: 'numeric' })}
            </span>
          </div>
        </div>

        {/* Display Mode Selector + Fullscreen */}
        <div className="flex flex-wrap items-center gap-2">
          <div className={`flex flex-wrap items-center p-1 rounded-xl border gap-1 ${subSurface}`}>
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
                  className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold flex items-center gap-1 transition whitespace-nowrap ${
                    active
                      ? opt.id === 'live'
                        ? 'bg-emerald-600 text-white shadow-sm'
                        : 'bg-blue-600 text-white shadow-sm'
                      : 'text-slate-600 hover:bg-white/60'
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
                className={`px-2 py-1.5 rounded-xl border text-xs font-semibold ${subSurface}`}
              />
              <span className="text-xs font-bold text-slate-400">→</span>
              <input
                type="date"
                value={customEnd}
                onChange={(e) => setCustomEnd(e.target.value)}
                className={`px-2 py-1.5 rounded-xl border text-xs font-semibold ${subSurface}`}
              />
            </div>
          )}

          <button
            onClick={handleManualRefresh}
            className={`p-2 rounded-xl border transition ${subSurface} hover:border-blue-400`}
            title="Sync Live Data"
          >
            <RefreshCw className={`w-4 h-4 ${isRefreshing ? 'animate-spin text-blue-600' : ''}`} />
          </button>

          <button
            onClick={toggleFullscreen}
            className="px-3 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold flex items-center gap-1.5 shadow-sm transition whitespace-nowrap"
            title="Toggle MD Office / Shop Floor Fullscreen TV Mode"
          >
            {isFullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
            <span className="hidden sm:inline">{isFullscreen ? 'Exit TV' : 'TV Display'}</span>
          </button>
        </div>
      </div>

      {/* ==================== CENTERED BUSBAR & POWER / CONTROL SYSTEM ARCHITECTURE ==================== */}
      <div className="relative">
        {/* Continuous Horizontal Main Busbar Rail (Desktop >= lg) connecting Left Power System <-> Center Synchro Hub <-> Right Control System */}
        <div className="hidden lg:block pointer-events-none mb-2">
          <div className="relative h-10 w-full flex items-center justify-center">
            <svg className="w-full h-full" viewBox="0 0 1200 40" preserveAspectRatio="none">
              {/* Outer Busbar Copper / Steel Rail */}
              <line x1="160" y1="20" x2="1040" y2="20" stroke={isDark ? '#334155' : '#cbd5e1'} strokeWidth="10" strokeLinecap="round" />
              {/* Left Power System Live Current Flow (Center -> Left) */}
              <line x1="600" y1="16" x2="160" y2="16" stroke="#f59e0b" strokeWidth="3.5" strokeDasharray="14 8">
                <animate attributeName="stroke-dashoffset" from="0" to="44" dur="1s" repeatCount="indefinite" />
              </line>
              <line x1="600" y1="24" x2="160" y2="24" stroke="#2563eb" strokeWidth="3.5" strokeDasharray="14 8">
                <animate attributeName="stroke-dashoffset" from="0" to="44" dur="1.2s" repeatCount="indefinite" />
              </line>
              {/* Right Control System Live Signal Flow (Center -> Right) */}
              <line x1="600" y1="16" x2="1040" y2="16" stroke="#06b6d4" strokeWidth="3" strokeDasharray="10 6">
                <animate attributeName="stroke-dashoffset" from="32" to="0" dur="1s" repeatCount="indefinite" />
              </line>
              <line x1="600" y1="24" x2="1040" y2="24" stroke="#10b981" strokeWidth="3" strokeDasharray="10 6">
                <animate attributeName="stroke-dashoffset" from="32" to="0" dur="1.15s" repeatCount="indefinite" />
              </line>
              {/* Left Dropper */}
              <line x1="160" y1="20" x2="160" y2="40" stroke="#f59e0b" strokeWidth="4" />
              {/* Center Incomer Node */}
              <circle cx="600" cy="20" r="9" fill="#2563eb" stroke="#ffffff" strokeWidth="3" />
              {/* Right Dropper */}
              <line x1="1040" y1="20" x2="1040" y2="40" stroke="#06b6d4" strokeWidth="4" />
            </svg>
            <div className={`absolute px-3 py-0.5 rounded-full text-[10px] font-extrabold tracking-widest border shadow-sm ${isDark ? 'bg-slate-900 border-blue-500/40 text-blue-400' : 'bg-white border-blue-300 text-blue-700'}`}>
              415V MAIN BUSBAR • LIVE SYNCHRONIZED FEED
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch relative">
          {/* ================= LEFT BRANCH: POWER SYSTEM (PRODUCTION) ================= */}
          <div className="lg:col-span-4 flex flex-col gap-3 order-2 lg:order-1">
            <div className={`rounded-2xl border-2 border-amber-500/50 p-3.5 relative overflow-hidden ${cardSurface}`}>
              <div className="absolute top-0 left-0 right-0 h-1.5 bg-gradient-to-r from-amber-500 via-blue-600 to-emerald-500" />
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="w-8 h-8 rounded-xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-amber-600">
                    <Zap className="w-4 h-4" />
                  </span>
                  <div>
                    <span className="text-[10px] font-extrabold uppercase tracking-widest text-amber-600 block">
                      POWER SYSTEM • L1 / L2 / L3 BUS
                    </span>
                    <h2 className="text-sm font-extrabold">Production &amp; Assembly Feeders</h2>
                  </div>
                </div>
                <button
                  onClick={() => onNavigateTab('assembly-lines')}
                  className="text-[11px] font-bold text-blue-600 hover:underline flex items-center gap-0.5"
                >
                  Lines <ArrowRight className="w-3 h-3" />
                </button>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-2 gap-2 mt-3">
                <div className={`p-2.5 rounded-xl border ${subSurface}`}>
                  <span className="text-[10px] font-bold text-slate-500 uppercase block">Active Floor</span>
                  <span className="text-xl font-extrabold text-blue-600">{prodStats.activeFloor.length}</span>
                  <span className="text-[10px] text-emerald-600 font-bold block">
                    {prodStats.runningActiveCount} Live Power
                  </span>
                </div>
                <div className={`p-2.5 rounded-xl border ${subSurface}`}>
                  <span className="text-[10px] font-bold text-slate-500 uppercase block">Delayed / Hold</span>
                  <span className={`text-xl font-extrabold ${prodStats.delayed.length > 0 ? 'text-rose-600' : 'text-emerald-600'}`}>
                    {prodStats.delayed.length}
                  </span>
                  <span className="text-[10px] text-slate-500 font-semibold block">
                    {prodStats.pausedActiveCount} Paused
                  </span>
                </div>
                <div
                  onClick={() => onNavigateTab('fg-line')}
                  className={`p-2.5 rounded-xl border cursor-pointer hover:border-emerald-400 transition ${subSurface}`}
                >
                  <span className="text-[10px] font-bold text-slate-500 uppercase block">FG Line Ready</span>
                  <span className="text-xl font-extrabold text-emerald-600">{prodStats.fgReady.length}</span>
                  <span className="text-[10px] text-slate-500 font-semibold block">Ready to Ship</span>
                </div>
                <div
                  onClick={() => onNavigateTab('dispatched-panels')}
                  className={`p-2.5 rounded-xl border cursor-pointer hover:border-indigo-400 transition ${subSurface}`}
                >
                  <span className="text-[10px] font-bold text-slate-500 uppercase block">Dispatched</span>
                  <span className="text-xl font-extrabold text-indigo-600">{prodStats.dispatched.length}</span>
                  <span className="text-[10px] text-slate-500 font-semibold block">
                    {prodStats.totalLotQty} Total Qty
                  </span>
                </div>
              </div>
            </div>

            {/* Assembly Line Circuit Breakers */}
            <div className={`rounded-2xl border p-3.5 flex-1 ${cardSurface}`}>
              <div className="flex items-center justify-between mb-2.5">
                <div className="flex items-center gap-1.5">
                  <Layers className="w-4 h-4 text-amber-600" />
                  <h3 className="text-xs font-extrabold uppercase tracking-wider">Assembly Line Bus Feeders</h3>
                </div>
                <span className="text-[10px] font-bold text-slate-500">{prodStats.lineFeeders.length} Feeders</span>
              </div>

              <div className="space-y-2">
                {prodStats.lineFeeders.length === 0 ? (
                  <p className="text-xs text-slate-500 py-4 text-center">No assembly line panels in selected range.</p>
                ) : (
                  prodStats.lineFeeders.map((line) => {
                    const pct = line.total > 0 ? Math.round((line.active / Math.max(prodStats.activeFloor.length, 1)) * 100) : 0;
                    return (
                      <div
                        key={line.name}
                        onClick={() => onNavigateTab('assembly-lines')}
                        className={`p-2.5 rounded-xl border cursor-pointer hover:border-blue-400 transition ${subSurface}`}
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
                            <span className="font-bold truncate">{line.name}</span>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            {line.running > 0 && (
                              <span className="px-1.5 py-0.5 rounded-md bg-emerald-500/15 text-emerald-600 text-[10px] font-extrabold">
                                {line.running} LIVE
                              </span>
                            )}
                            {line.delayed > 0 && (
                              <span className="px-1.5 py-0.5 rounded-md bg-rose-500/15 text-rose-600 text-[10px] font-extrabold">
                                {line.delayed} HOLD
                              </span>
                            )}
                            <span className="font-extrabold text-blue-600">{line.active} Active</span>
                          </div>
                        </div>
                        <div className="w-full h-1.5 rounded-full bg-slate-200 overflow-hidden">
                          <div
                            className={`h-full rounded-full transition-all ${
                              line.delayed > 0 ? 'bg-rose-500' : 'bg-gradient-to-r from-amber-500 to-blue-600'
                            }`}
                            style={{ width: `${Math.min(100, Math.max(8, pct))}%` }}
                          />
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          </div>

          {/* ================= CENTER HUB: SYNCHRO MAIN INCOMER & BUSBAR ================= */}
          <div className="lg:col-span-4 flex flex-col justify-between gap-3 order-1 lg:order-2">
            <div className={`rounded-3xl border-2 border-blue-500/50 p-5 flex flex-col items-center justify-center text-center relative overflow-hidden flex-1 ${cardSurface}`}>
              {/* Live Busbar Current Conduits */}
              <svg
                className="hidden lg:block absolute inset-0 w-full h-full pointer-events-none opacity-55"
                viewBox="0 0 400 340"
                preserveAspectRatio="none"
              >
                {/* Top Vertical Incomer Feed */}
                <line x1="200" y1="0" x2="200" y2="65" stroke="#2563eb" strokeWidth="5" strokeDasharray="10 6">
                  <animate attributeName="stroke-dashoffset" from="32" to="0" dur="0.9s" repeatCount="indefinite" />
                </line>
                {/* Left Power System Bus Connections */}
                <path d="M 0 120 L 110 120 L 145 155" stroke="#f59e0b" strokeWidth="4" fill="none" strokeDasharray="12 6">
                  <animate attributeName="stroke-dashoffset" from="0" to="36" dur="1.1s" repeatCount="indefinite" />
                </path>
                <path d="M 0 170 L 130 170" stroke="#2563eb" strokeWidth="5" fill="none" strokeDasharray="12 6">
                  <animate attributeName="stroke-dashoffset" from="0" to="36" dur="1s" repeatCount="indefinite" />
                </path>
                <path d="M 0 220 L 110 220 L 145 185" stroke="#10b981" strokeWidth="4" fill="none" strokeDasharray="12 6">
                  <animate attributeName="stroke-dashoffset" from="0" to="36" dur="1.1s" repeatCount="indefinite" />
                </path>

                {/* Right Control System Bus Connections */}
                <path d="M 400 120 L 290 120 L 255 155" stroke="#06b6d4" strokeWidth="3.5" fill="none" strokeDasharray="8 5">
                  <animate attributeName="stroke-dashoffset" from="26" to="0" dur="1s" repeatCount="indefinite" />
                </path>
                <path d="M 400 170 L 270 170" stroke="#8b5cf6" strokeWidth="3.5" fill="none" strokeDasharray="8 5">
                  <animate attributeName="stroke-dashoffset" from="26" to="0" dur="0.9s" repeatCount="indefinite" />
                </path>
                <path d="M 400 220 L 290 220 L 255 185" stroke="#f43f5e" strokeWidth="3.5" fill="none" strokeDasharray="8 5">
                  <animate attributeName="stroke-dashoffset" from="26" to="0" dur="1.1s" repeatCount="indefinite" />
                </path>

                {/* Bottom Outgoing Feeder Trunk to Target vs Actual Bus */}
                <line x1="200" y1="275" x2="200" y2="340" stroke="#10b981" strokeWidth="5" strokeDasharray="10 6">
                  <animate attributeName="stroke-dashoffset" from="32" to="0" dur="0.9s" repeatCount="indefinite" />
                </line>
              </svg>

              <span className="px-3 py-1 rounded-full text-[10px] font-extrabold uppercase tracking-widest bg-blue-600/10 text-blue-600 border border-blue-500/25 mb-3 relative z-10">
                MAIN INCOMER • MASTER BUSBAR
              </span>

              {/* Center Synchro Logo */}
              <div className="relative z-10 w-28 h-28 sm:w-32 sm:h-32 rounded-3xl bg-white p-3 shadow-xl border-4 border-blue-500/35 flex items-center justify-center mb-3">
                <div className="absolute -inset-2 rounded-[28px] border-2 border-dashed border-amber-500/45 animate-pulse pointer-events-none" />
                <Image
                  src="/synchro-logo.png"
                  alt="Synchro Electricals"
                  width={112}
                  height={112}
                  className="object-contain"
                  priority
                />
              </div>

              <h2 className="text-base sm:text-xl font-extrabold tracking-tight relative z-10">
                SYNCHRO ELECTRICALS
              </h2>
              <p className="text-[11px] text-slate-500 font-semibold relative z-10">
                Power System &amp; Control System Bus Hub
              </p>

              {/* Center Busbar Summary Strip */}
              <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-2 gap-2 w-full mt-4 relative z-10">
                <div className={`p-2.5 rounded-xl border ${subSurface}`}>
                  <span className="text-[9px] font-bold uppercase text-slate-500 block">Panels</span>
                  <span className="text-lg font-extrabold text-blue-600">{prodStats.totalPanels}</span>
                </div>
                <div className={`p-2.5 rounded-xl border ${subSurface}`}>
                  <span className="text-[9px] font-bold uppercase text-slate-500 block">Target Achv</span>
                  <span className={`text-lg font-extrabold ${processTargetRows.overallPct >= 80 ? 'text-emerald-600' : 'text-amber-600'}`}>
                    {processTargetRows.overallPct}%
                  </span>
                </div>
                <div className={`p-2.5 rounded-xl border ${subSurface}`}>
                  <span className="text-[9px] font-bold uppercase text-slate-500 block">QC Pass Rate</span>
                  <span className="text-lg font-extrabold text-emerald-600">{qcStats.passRate}%</span>
                </div>
                <div className={`p-2.5 rounded-xl border ${subSurface}`}>
                  <span className="text-[9px] font-bold uppercase text-slate-500 block">Active Alerts</span>
                  <span
                    className={`text-lg font-extrabold ${
                      activeQCAlerts.length + prodStats.delayed.length > 0 ? 'text-rose-600' : 'text-emerald-600'
                    }`}
                  >
                    {activeQCAlerts.length + prodStats.delayed.length}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* ================= RIGHT BRANCH: CONTROL SYSTEM (QC & INTERLOCKS) ================= */}
          <div className="lg:col-span-4 flex flex-col gap-3 order-3">
            <div className={`rounded-2xl border-2 border-cyan-500/50 p-3.5 relative overflow-hidden ${cardSurface}`}>
              <div className="absolute top-0 left-0 right-0 h-1.5 bg-gradient-to-r from-cyan-500 via-violet-500 to-rose-500" />
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="w-8 h-8 rounded-xl bg-cyan-500/15 border border-cyan-500/30 flex items-center justify-center text-cyan-600">
                    <Microscope className="w-4 h-4" />
                  </span>
                  <div>
                    <span className="text-[10px] font-extrabold uppercase tracking-widest text-cyan-600 block">
                      CONTROL SYSTEM • 24V SIGNAL BUS
                    </span>
                    <h2 className="text-sm font-extrabold">QC Protection &amp; Interlock Relays</h2>
                  </div>
                </div>
                <button
                  onClick={() => onNavigateTab('qc-management')}
                  className="text-[11px] font-bold text-cyan-600 hover:underline flex items-center gap-0.5"
                >
                  QC <ArrowRight className="w-3 h-3" />
                </button>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-2 gap-2 mt-3">
                <div className={`p-2.5 rounded-xl border ${subSurface}`}>
                  <span className="text-[10px] font-bold text-slate-500 uppercase block">QC Inspected</span>
                  <span className="text-xl font-extrabold text-cyan-600">{qcStats.totalInspected}</span>
                  <span className="text-[10px] text-slate-500 font-semibold block">
                    {qcMetrics?.logs.length || 0} Logs
                  </span>
                </div>
                <div className={`p-2.5 rounded-xl border ${subSurface}`}>
                  <span className="text-[10px] font-bold text-slate-500 uppercase block">Pass / Defect</span>
                  <span className="text-xl font-extrabold text-emerald-600">{qcStats.passRate}%</span>
                  <span className="text-[10px] text-rose-600 font-bold block">
                    {qcStats.totalDefects} Defects ({qcStats.defectRate}%)
                  </span>
                </div>
                <div
                  onClick={() => onNavigateTab('qc-management')}
                  className={`p-2.5 rounded-xl border cursor-pointer hover:border-amber-400 transition ${subSurface}`}
                >
                  <span className="text-[10px] font-bold text-slate-500 uppercase block">QC Ready Queue</span>
                  <span className="text-xl font-extrabold text-amber-600">{qcReadyPanels.length}</span>
                  <span className="text-[10px] text-slate-500 font-semibold block">Awaiting F-QC-04</span>
                </div>
                <div
                  onClick={() => onNavigateTab('rework-register')}
                  className={`p-2.5 rounded-xl border cursor-pointer hover:border-rose-400 transition ${subSurface}`}
                >
                  <span className="text-[10px] font-bold text-slate-500 uppercase block">QC Trip Alerts</span>
                  <span className={`text-xl font-extrabold ${activeQCAlerts.length > 0 ? 'text-rose-600' : 'text-emerald-600'}`}>
                    {activeQCAlerts.length}
                  </span>
                  <span className="text-[10px] text-slate-500 font-semibold block">
                    {qcStats.sentToQCRecheck} In Re-Check
                  </span>
                </div>
              </div>
            </div>

            {/* QC Ready & Rework Trip Relay Box */}
            <div className={`rounded-2xl border p-3.5 flex-1 space-y-3 ${cardSurface}`}>
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <div className="flex items-center gap-1.5">
                    <Bell className="w-4 h-4 text-amber-600" />
                    <h3 className="text-xs font-extrabold uppercase tracking-wider">Final QC Ready Feed</h3>
                  </div>
                  <span className="text-[10px] font-bold text-amber-600">{qcReadyPanels.length} Waiting</span>
                </div>
                {qcReadyPanels.length === 0 ? (
                  <p className={`text-xs p-2.5 rounded-xl border text-center text-slate-500 ${subSurface}`}>
                    All labeled panels have cleared Final QC.
                  </p>
                ) : (
                  <div className="space-y-1.5">
                    {qcReadyPanels.slice(0, 3).map((jc) => (
                      <div
                        key={jc.id}
                        onClick={() => (onOpenPanelWizard ? onOpenPanelWizard(jc.job_card_no) : onNavigateTab('qc-management'))}
                        className={`px-2.5 py-2 rounded-xl border flex items-center justify-between gap-2 cursor-pointer hover:border-amber-400 transition text-xs ${subSurface}`}
                      >
                        <div className="min-w-0">
                          <span className="font-mono font-bold text-blue-600">{jc.job_card_no}</span>
                          <span className="text-slate-500 ml-1.5 truncate">{jc.product_name}</span>
                        </div>
                        <span className="px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-600 text-[10px] font-bold shrink-0">
                          F-QC-04
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="pt-2 border-t border-slate-200/70">
                <div className="flex items-center justify-between mb-1.5">
                  <div className="flex items-center gap-1.5">
                    <ShieldAlert className="w-4 h-4 text-rose-600" />
                    <h3 className="text-xs font-extrabold uppercase tracking-wider">QC Trip / Rework Loop</h3>
                  </div>
                  <span className="text-[10px] font-bold text-slate-500">
                    {qcStats.verifiedOK} OK • {qcStats.pendingDefects} Open
                  </span>
                </div>
                {activeQCAlerts.length === 0 ? (
                  <div className={`p-2.5 rounded-xl border text-xs flex items-center gap-2 text-emerald-600 font-semibold ${subSurface}`}>
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    <span>Zero active QC rework trip alerts.</span>
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    {activeQCAlerts.slice(0, 3).map((al) => (
                      <div
                        key={al.id}
                        onClick={() => onNavigateTab('rework-register')}
                        className={`px-2.5 py-2 rounded-xl border flex items-center justify-between gap-2 cursor-pointer hover:border-rose-400 transition text-xs ${subSurface}`}
                      >
                        <div className="min-w-0">
                          <span className="font-mono font-bold text-rose-600">{al.job_card_no}</span>
                          <span className="text-slate-500 ml-1.5 truncate">{al.reason || al.item_name}</span>
                        </div>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold shrink-0 ${
                            al.floor_status === 'sent_to_qc'
                              ? 'bg-blue-500/15 text-blue-600'
                              : 'bg-rose-500/15 text-rose-600'
                          }`}
                        >
                          {al.floor_status === 'sent_to_qc' ? 'QC Re-Check' : 'Fix Needed'}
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

      {/* ==================== TARGET VS ACTUAL PRODUCTION BY PROCESS ==================== */}
      <div className={`rounded-2xl border-2 border-emerald-500/40 p-4 relative overflow-hidden ${cardSurface}`}>
        <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-amber-500 via-emerald-500 to-cyan-500" />
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-3">
          <div className="flex items-center gap-2.5">
            <span className="w-9 h-9 rounded-xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-600 shrink-0">
              <Target className="w-5 h-5" />
            </span>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="text-sm sm:text-base font-extrabold tracking-tight">
                  TARGET VS ACTUAL PRODUCTION (BY PROCESS)
                </h3>
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold bg-emerald-500/15 text-emerald-600 border border-emerald-500/30">
                  {processTargetRows.totalActual} / {processTargetRows.totalTarget} ({processTargetRows.overallPct}%)
                </span>
              </div>
              <p className="text-[11px] text-slate-500 font-medium">
                {dateRange.daysCount} day{dateRange.daysCount > 1 ? 's' : ''} window • Targets configured by Production per process stage
              </p>
            </div>
          </div>

          {canEditTargets && (
            <button
              onClick={() => {
                setDraftTargets({ ...processTargets });
                setIsTargetModalOpen(true);
              }}
              className="px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold flex items-center gap-1.5 shadow-sm transition whitespace-nowrap self-start sm:self-auto"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>Set Process Targets</span>
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-2.5">
          {processTargetRows.rows.map((row) => {
            const statusColor =
              row.pct >= 100
                ? 'text-emerald-600 bg-emerald-500/15 border-emerald-500/30'
                : row.pct >= 60
                ? 'text-amber-600 bg-amber-500/15 border-amber-500/30'
                : 'text-rose-600 bg-rose-500/15 border-rose-500/30';
            const barColor =
              row.pct >= 100
                ? 'bg-emerald-500'
                : row.pct >= 60
                ? 'bg-amber-500'
                : 'bg-rose-500';

            return (
              <div key={row.idx} className={`p-3 rounded-xl border space-y-2 ${subSurface}`}>
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <span className="text-[10px] font-bold text-slate-500 uppercase block">
                      Process {row.idx + 1}
                    </span>
                    <h4 className="text-xs font-extrabold truncate">{row.name}</h4>
                  </div>
                  <span className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold border shrink-0 ${statusColor}`}>
                    {row.pct}%
                  </span>
                </div>

                <div className="flex items-baseline justify-between text-xs">
                  <div>
                    <span className="text-slate-500 font-semibold">Actual: </span>
                    <span className="text-base font-extrabold text-blue-600">{row.actual}</span>
                    <span className="text-slate-400 font-bold"> / {row.target}</span>
                  </div>
                  <span className="text-[10px] font-bold text-slate-500">
                    {row.wip} WIP Now
                  </span>
                </div>

                <div className="w-full h-2 rounded-full bg-slate-200 overflow-hidden">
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

      {/* ==================== BOTTOM LIVE SYSTEM FEEDS ==================== */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Power System Live Feed */}
        <div className={`rounded-2xl border p-4 ${cardSurface}`}>
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2">
              <Activity className="w-4 h-4 text-amber-600" />
              <h3 className="text-xs sm:text-sm font-extrabold uppercase tracking-wider">
                Power System Feed — Active Shop Floor Panels
              </h3>
            </div>
            <span className="text-[11px] font-bold text-blue-600">{prodStats.activeFloor.length} Active</span>
          </div>

          <div className="space-y-2 max-h-[260px] overflow-y-auto pr-1">
            {prodStats.activeFloor.length === 0 ? (
              <p className="text-xs text-slate-500 py-6 text-center">No active shop floor panels in selected period.</p>
            ) : (
              prodStats.activeFloor.slice(0, 8).map((jc) => {
                const isRunning = prodStats.activeTimerIds.has(jc.id);
                return (
                  <div
                    key={jc.id}
                    onClick={() => (onOpenPanelWizard ? onOpenPanelWizard(jc.job_card_no) : onNavigateTab('assembly-lines'))}
                    className={`p-2.5 rounded-xl border flex items-center justify-between gap-2 cursor-pointer hover:border-blue-400 transition text-xs ${subSurface}`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="font-mono font-bold text-blue-600">{jc.job_card_no}</span>
                        <span className="font-bold truncate">{jc.product_name}</span>
                        {isRunning && (
                          <span className="px-1.5 py-0.5 rounded-md bg-emerald-500/15 text-emerald-600 text-[9px] font-extrabold">
                            POWER ON
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-slate-500 truncate">
                        {jc.assemblyLine || jc.assembly_line} • Stage {(jc.current_stage_idx || 0) + 1}: {jc.current_stage}
                      </p>
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold border shrink-0 ${
                        jc.status === 'delayed'
                          ? 'bg-rose-500/15 text-rose-600 border-rose-500/30'
                          : 'bg-blue-500/15 text-blue-600 border-blue-500/30'
                      }`}
                    >
                      {jc.status === 'delayed' ? 'Delayed' : `Qty ${jc.lot_qty}`}
                    </span>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Control System Live Signal */}
        <div className={`rounded-2xl border p-4 ${cardSurface}`}>
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2">
              <Gauge className="w-4 h-4 text-cyan-600" />
              <h3 className="text-xs sm:text-sm font-extrabold uppercase tracking-wider">
                Control System Signal — Latest QC Inspections
              </h3>
            </div>
            <span className="text-[11px] font-bold text-cyan-600">{latestQCRecords.length} Recent</span>
          </div>

          <div className="space-y-2 max-h-[260px] overflow-y-auto pr-1">
            {latestQCRecords.length === 0 ? (
              <p className="text-xs text-slate-500 py-6 text-center">No QC inspection records in selected period.</p>
            ) : (
              latestQCRecords.map((q, idx) => (
                <div
                  key={q.id || idx}
                  onClick={() => onNavigateTab('qc-management')}
                  className={`p-2.5 rounded-xl border flex items-center justify-between gap-2 cursor-pointer hover:border-cyan-400 transition text-xs ${subSurface}`}
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="font-mono font-bold text-cyan-600">
                        {q.serial_no || q.job_card_no || '—'}
                      </span>
                      <span className="font-bold truncate">{q.item_name}</span>
                    </div>
                    <p className="text-[11px] text-slate-500 truncate">
                      {q.log_date} • {q.stage} • {q.employee_name || 'QC'}
                    </p>
                  </div>
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold border shrink-0 ${
                      q.status === 'Accepted'
                        ? 'bg-emerald-500/15 text-emerald-600 border-emerald-500/30'
                        : q.status === 'Rework'
                        ? 'bg-amber-500/15 text-amber-600 border-amber-500/30'
                        : 'bg-rose-500/15 text-rose-600 border-rose-500/30'
                    }`}
                  >
                    {q.status}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* ==================== SET PROCESS TARGETS MODAL (PRODUCTION) ==================== */}
      {isTargetModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className={`w-full max-w-xl rounded-3xl border shadow-2xl overflow-hidden ${cardSurface}`}>
            <div className="p-4 sm:p-5 border-b border-slate-200/80 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Target className="w-5 h-5 text-blue-600" />
                <div>
                  <h3 className="text-sm sm:text-base font-extrabold">Set Daily Process Targets</h3>
                  <p className="text-[11px] text-slate-500">
                    Configure daily target panels/items for each production process
                  </p>
                </div>
              </div>
              <button
                onClick={() => setIsTargetModalOpen(false)}
                className="p-1.5 rounded-xl hover:bg-slate-200/50 transition"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 sm:p-5 space-y-3 max-h-[65vh] overflow-y-auto">
              {/* Quick Apply All */}
              <div className={`p-3 rounded-xl border flex items-center justify-between gap-2 ${subSurface}`}>
                <span className="text-xs font-bold">Quick Apply All Processes:</span>
                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    min={0}
                    value={bulkTargetValue}
                    onChange={(e) => setBulkTargetValue(e.target.value)}
                    className={`w-20 px-2.5 py-1 rounded-lg border text-xs font-bold text-center ${subSurface}`}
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
                    className="px-3 py-1 rounded-lg bg-slate-800 text-white text-xs font-bold hover:bg-slate-700 transition"
                  >
                    Apply All
                  </button>
                </div>
              </div>

              {/* Per-Process Rows */}
              <div className="space-y-2">
                {PRODUCTION_STAGES.map((st, idx) => (
                  <div
                    key={idx}
                    className={`p-2.5 rounded-xl border flex items-center justify-between gap-3 ${subSurface}`}
                  >
                    <div className="min-w-0">
                      <span className="text-[10px] font-bold text-slate-500 uppercase">Stage {idx + 1}</span>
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
                        className={`w-20 px-2.5 py-1.5 rounded-xl border text-xs font-extrabold text-center ${subSurface}`}
                      />
                      <span className="text-[10px] font-semibold text-slate-500">/ day</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="p-4 border-t border-slate-200/80 flex items-center justify-end gap-2">
              <button
                onClick={() => setIsTargetModalOpen(false)}
                className={`px-4 py-2 rounded-xl border text-xs font-bold ${subSurface}`}
              >
                Cancel
              </button>
              <button
                onClick={handleSaveTargets}
                className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold flex items-center gap-1.5 shadow-sm transition"
              >
                <Save className="w-3.5 h-3.5" />
                <span>Save Targets</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

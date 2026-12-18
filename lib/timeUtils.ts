import { StageLog } from '@/types';

/** Format Date as YYYY-MM-DD in local timezone (avoids UTC midnight date-shift) */
export function formatLocalDate(d: Date = new Date()): string {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/** Format past Date offset by `days` days as YYYY-MM-DD in local timezone */
export function formatLocalDateDaysAgo(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() - days);
  return formatLocalDate(d);
}

/** Returns true if local wall-clock time is at or past 7:00 PM (19:00) */
export function hasReached7PMCutoff(d: Date = new Date()): boolean {
  return d.getHours() >= 19;
}

/** Returns local 7:00 PM (19:00:00.000) timestamp in ms for the date of `anchorMs` */
export function get7PMCutoffMs(anchorMs: number): number {
  const d = new Date(anchorMs);
  d.setHours(19, 0, 0, 0);
  return d.getTime();
}

/** Compute active working elapsed seconds for a stage, respecting pause state and 7 PM cutoff */
export function computeStageElapsedSeconds(
  stage: Pick<StageLog, 'status' | 'is_timer_paused' | 'accumulated_seconds' | 'last_resumed_at' | 'started_at'>,
  nowMs: number = Date.now(),
  allowOvertime: boolean = false
): number {
  let total = Math.max(0, Number(stage.accumulated_seconds) || 0);
  if (stage.status !== 'in_progress') return total;
  if (stage.is_timer_paused) return total;

  const anchorIso = stage.last_resumed_at || (total === 0 ? stage.started_at : null);
  if (anchorIso) {
    const startMs = new Date(anchorIso).getTime();
    if (!Number.isNaN(startMs)) {
      let effectiveNowMs = nowMs;
      if (!allowOvertime) {
        const cutoffMs = get7PMCutoffMs(startMs);
        if (startMs < cutoffMs && effectiveNowMs > cutoffMs) {
          effectiveNowMs = cutoffMs;
        }
      }
      total += Math.max(0, Math.floor((effectiveNowMs - startMs) / 1000));
    }
  }
  return total;
}

export function formatSecondsHMS(totalSeconds: number): string {
  const clamped = Math.max(0, Math.floor(totalSeconds));
  const hrs = Math.floor(clamped / 3600);
  const mins = Math.floor((clamped % 3600) / 60);
  const secs = clamped % 60;
  return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

/** Format YYYY-MM-DD or ISO date string as DD/MM/YYYY */
export function formatDisplayDate(raw?: string | null, fallback: string = '—'): string {
  if (!raw) return fallback;
  const trimmed = String(raw).trim();
  if (!trimmed) return fallback;
  const ymd = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (ymd) {
    return `${ymd[3]}/${ymd[2]}/${ymd[1]}`;
  }
  const d = new Date(trimmed);
  if (Number.isNaN(d.getTime())) return trimmed;
  const day = String(d.getDate()).padStart(2, '0');
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const year = d.getFullYear();
  return `${day}/${month}/${year}`;
}

/** Format ISO timestamp as DD/MM/YYYY HH:mm */
export function formatDisplayDateTime(raw?: string | null, fallback: string = '—'): string {
  if (!raw) return fallback;
  const trimmed = String(raw).trim();
  if (!trimmed) return fallback;
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    return formatDisplayDate(trimmed, fallback);
  }
  const d = new Date(trimmed);
  if (Number.isNaN(d.getTime())) return trimmed;
  const day = String(d.getDate()).padStart(2, '0');
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const year = d.getFullYear();
  const hrs = String(d.getHours()).padStart(2, '0');
  const mins = String(d.getMinutes()).padStart(2, '0');
  return `${day}/${month}/${year} ${hrs}:${mins}`;
}

/** Format human-readable duration between two timestamps (e.g. "2h 15m" or "1d 4h") */
export function formatDurationBetween(startRaw?: string | null, endRaw?: string | null): string | null {
  if (!startRaw || !endRaw) return null;
  const s = new Date(startRaw).getTime();
  const e = new Date(endRaw).getTime();
  if (Number.isNaN(s) || Number.isNaN(e) || e < s) return null;
  const totalMins = Math.max(1, Math.round((e - s) / 60000));
  const days = Math.floor(totalMins / 1440);
  const hrs = Math.floor((totalMins % 1440) / 60);
  const mins = totalMins % 60;
  if (days > 0) return `${days}d ${hrs}h`;
  if (hrs > 0) return `${hrs}h ${mins}m`;
  return `${mins}m`;
}

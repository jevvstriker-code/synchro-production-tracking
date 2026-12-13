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

/** Compute active working elapsed seconds for a stage, respecting pause state */
export function computeStageElapsedSeconds(
  stage: Pick<StageLog, 'status' | 'is_timer_paused' | 'accumulated_seconds' | 'last_resumed_at' | 'started_at'>,
  nowMs: number = Date.now()
): number {
  let total = Math.max(0, Number(stage.accumulated_seconds) || 0);
  if (stage.status !== 'in_progress') return total;
  if (stage.is_timer_paused) return total;

  const anchorIso = stage.last_resumed_at || (total === 0 ? stage.started_at : null);
  if (anchorIso) {
    const startMs = new Date(anchorIso).getTime();
    if (!Number.isNaN(startMs)) {
      total += Math.max(0, Math.floor((nowMs - startMs) / 1000));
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

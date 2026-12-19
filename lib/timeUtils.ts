import { StageLog } from '@/types';

const IST_TIMEZONE = 'Asia/Kolkata';

/** Extract YYYY, MM, DD, HH, mm, ss parts in Indian Standard Time (Asia/Kolkata) */
export function getISTParts(d: Date = new Date()) {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: IST_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).formatToParts(d);

  const get = (type: string) => parts.find((p) => p.type === type)?.value || '00';
  const hourNum = Number(get('hour')) % 24;
  return {
    year: get('year'),
    month: get('month'),
    day: get('day'),
    hour: String(hourNum).padStart(2, '0'),
    minute: get('minute'),
    second: get('second'),
  };
}

/** Format Date as YYYY-MM-DD in Indian Standard Time (Asia/Kolkata) */
export function formatLocalDate(d: Date = new Date()): string {
  const { year, month, day } = getISTParts(d);
  return `${year}-${month}-${day}`;
}

/** Format past Date offset by `days` days as YYYY-MM-DD in Indian Standard Time */
export function formatLocalDateDaysAgo(days: number): string {
  const d = new Date(Date.now() - days * 86400000);
  return formatLocalDate(d);
}

/** Format Date as HH:mm:ss in Indian Standard Time (Asia/Kolkata) */
export function formatISTTime(d: Date = new Date()): string {
  const { hour, minute, second } = getISTParts(d);
  return `${hour}:${minute}:${second}`;
}

/** Format Date as HH:mm in Indian Standard Time (Asia/Kolkata) */
export function formatISTTimeShort(d: Date = new Date()): string {
  const { hour, minute } = getISTParts(d);
  return `${hour}:${minute}`;
}

/** Returns true if IST wall-clock time is at or past 7:00 PM (19:00 IST) */
export function hasReached7PMCutoff(d: Date = new Date()): boolean {
  const { hour } = getISTParts(d);
  return Number(hour) >= 19;
}

/** Returns IST 7:00 PM (19:00:00+05:30) timestamp in ms for the IST date of `anchorMs` */
export function get7PMCutoffMs(anchorMs: number): number {
  const istDate = formatLocalDate(new Date(anchorMs));
  return new Date(`${istDate}T19:00:00+05:30`).getTime();
}

/** Compute active working elapsed seconds for a stage, respecting pause state and 7 PM IST cutoff */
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

/** Format YYYY-MM-DD or ISO date string as DD/MM/YYYY in IST */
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
  const { day, month, year } = getISTParts(d);
  return `${day}/${month}/${year}`;
}

/** Format ISO timestamp as DD/MM/YYYY HH:mm in IST (Asia/Kolkata) */
export function formatDisplayDateTime(raw?: string | null, fallback: string = '—'): string {
  if (!raw) return fallback;
  const trimmed = String(raw).trim();
  if (!trimmed) return fallback;
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    return formatDisplayDate(trimmed, fallback);
  }
  const d = new Date(trimmed);
  if (Number.isNaN(d.getTime())) return trimmed;
  const { day, month, year, hour, minute } = getISTParts(d);
  return `${day}/${month}/${year} ${hour}:${minute}`;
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

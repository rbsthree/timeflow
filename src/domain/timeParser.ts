import type { TimeFormat } from './types';

/**
 * Formats a Date (or epoch ms) into YYYY-MM-DD in local time.
 */
export function toDateKey(input: Date | number = new Date()): string {
  const d = typeof input === 'number' ? new Date(input) : input;
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function parseDateKey(dateKey: string): Date {
  const [y, m, d] = dateKey.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1, 0, 0, 0, 0);
}

export function addDaysToDateKey(dateKey: string, deltaDays: number): string {
  const d = parseDateKey(dateKey);
  d.setDate(d.getDate() + deltaDays);
  return toDateKey(d);
}

export function getWeekBounds(dateKey: string, weekStartsOn: 0 | 1 = 1): { startKey: string; endKey: string } {
  const d = parseDateKey(dateKey);
  const dow = d.getDay(); // 0=Sun..6=Sat
  const diff = (dow - weekStartsOn + 7) % 7;
  const start = new Date(d);
  start.setDate(d.getDate() - diff);
  const end = new Date(start);
  end.setDate(start.getDate() + 6);
  return { startKey: toDateKey(start), endKey: toDateKey(end) };
}

export function formatDateHeading(dateKey: string, todayKey: string = toDateKey()): string {
  const d = parseDateKey(dateKey);
  const yesterdayKey = addDaysToDateKey(todayKey, -1);
  const formatted = d.toLocaleDateString(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: d.getFullYear() !== new Date().getFullYear() ? 'numeric' : undefined,
  });
  if (dateKey === todayKey) return `Today — ${formatted}`;
  if (dateKey === yesterdayKey) return `Yesterday — ${formatted}`;
  return formatted;
}

export function formatTimeDisplay(ms: number | null, format: TimeFormat = '12h'): string {
  if (ms === null || !Number.isFinite(ms)) return '';
  const d = new Date(ms);
  const h24 = d.getHours();
  const m = d.getMinutes();
  const mm = String(m).padStart(2, '0');
  if (format === '24h') {
    return `${String(h24).padStart(2, '0')}:${mm}`;
  }
  const suffix = h24 >= 12 ? 'PM' : 'AM';
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h12}:${mm} ${suffix}`;
}

export function formatDurationExact(totalSeconds: number): string {
  const s = Math.max(0, Math.round(totalSeconds));
  const hrs = Math.floor(s / 3600);
  const mins = Math.floor((s % 3600) / 60);
  if (hrs === 0) return `${mins}m`;
  return `${hrs}h ${String(mins).padStart(2, '0')}m`;
}

export function formatLiveClock(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  const hrs = Math.floor(s / 3600);
  const mins = Math.floor((s % 3600) / 60);
  const secs = s % 60;
  return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

/**
 * Matches Time.xlsm's 0.1h rounding formula:
 * ROUND(ROUND((end - start) * 86400, 0) / 360, 0) / 10
 * 3 minutes (180s) rounds UP to 0.1h; 179s rounds DOWN to 0.0h.
 */
export function roundSecondsToTenths(seconds: number): number {
  if (!Number.isFinite(seconds) || seconds <= 0) return 0;
  const wholeSeconds = Math.round(seconds);
  return Math.round(wholeSeconds / 360) / 10;
}

export function computeEntryExactSeconds(startTimeMs: number, endTimeMs: number | null): number {
  if (endTimeMs === null || endTimeMs < startTimeMs) return 0;
  return Math.max(0, Math.round((endTimeMs - startTimeMs) / 1000));
}

export interface ParseTimeOptions {
  dateKey: string;
  role: 'start' | 'end';
  /** Reference epoch ms for 'end' inference (typically startTimeMs), or current clock for 'start' */
  referenceMs?: number;
  nowMs?: number;
}

export interface ParseTimeResult {
  ok: true;
  epochMs: number;
}

export interface ParseTimeError {
  ok: false;
  reason: string;
}

function buildEpochOnDate(dateKey: string, hour24: number, minute: number): number {
  const d = parseDateKey(dateKey);
  d.setHours(hour24, minute, 0, 0);
  return d.getTime();
}

/**
 * Forgiving time parser inspired by Time.xlsm:
 * Accepts: "604", "1230", "6:04", "6:04 PM", "6:04p", "604p", "18:04", "1804", "9", "9a", "now"
 */
export function parseTimeInput(
  rawInput: string,
  options: ParseTimeOptions,
): ParseTimeResult | ParseTimeError {
  const trimmed = rawInput.trim().toLowerCase();
  if (!trimmed) {
    return { ok: false, reason: 'Empty time' };
  }

  const nowMs = options.nowMs ?? Date.now();
  if (trimmed === 'now' || trimmed === 'n') {
    const nowDate = new Date(nowMs);
    return {
      ok: true,
      epochMs: buildEpochOnDate(options.dateKey, nowDate.getHours(), nowDate.getMinutes()),
    };
  }

  // Extract optional AM/PM suffix
  const suffixMatch = trimmed.match(/^(.+?)\s*(a|am|p|pm)\s*$/i);
  const suffixRaw = suffixMatch ? suffixMatch[2].toLowerCase() : null;
  const suffix: 'am' | 'pm' | null = suffixRaw
    ? suffixRaw.startsWith('a')
      ? 'am'
      : 'pm'
    : null;
  const body = (suffixMatch ? suffixMatch[1] : trimmed).trim();

  let hours: number;
  let minutes: number;

  if (body.includes(':')) {
    const parts = body.split(':');
    if (parts.length !== 2 || !/^\d{1,2}$/.test(parts[0]) || !/^\d{2}$/.test(parts[1])) {
      return { ok: false, reason: 'Use H:MM or HMM (e.g., 6:04 or 604)' };
    }
    hours = Number(parts[0]);
    minutes = Number(parts[1]);
  } else if (/^\d{1,4}$/.test(body)) {
    if (body.length <= 2) {
      hours = Number(body);
      minutes = 0;
    } else if (body.length === 3) {
      hours = Number(body.slice(0, 1));
      minutes = Number(body.slice(1, 3));
    } else {
      hours = Number(body.slice(0, 2));
      minutes = Number(body.slice(2, 4));
    }
  } else {
    return { ok: false, reason: 'Invalid time format (try 6:04 PM or 604)' };
  }

  if (minutes < 0 || minutes > 59) {
    return { ok: false, reason: 'Minutes must be 00–59' };
  }

  if (suffix !== null) {
    if (hours < 1 || hours > 12) {
      return { ok: false, reason: 'With AM/PM, hours must be 1–12' };
    }
    const hour24 = suffix === 'am' ? (hours === 12 ? 0 : hours) : hours === 12 ? 12 : hours + 12;
    return { ok: true, epochMs: buildEpochOnDate(options.dateKey, hour24, minutes) };
  }

  // No explicit AM/PM suffix
  if (hours === 0 || hours >= 13) {
    if (hours > 23) {
      return { ok: false, reason: 'Hours must be 0–23' };
    }
    return { ok: true, epochMs: buildEpochOnDate(options.dateKey, hours, minutes) };
  }

  // Ambiguous 1..12 hour without AM/PM suffix
  const amHour = hours === 12 ? 0 : hours;
  const pmHour = hours === 12 ? 12 : hours + 12;
  const amCandidate = buildEpochOnDate(options.dateKey, amHour, minutes);
  const pmCandidate = buildEpochOnDate(options.dateKey, pmHour, minutes);

  if (options.role === 'end' && options.referenceMs !== undefined) {
    // End time: prefer the candidate >= startTime that is closest to startTime
    const startMs = options.referenceMs;
    const validCandidates = [amCandidate, pmCandidate].filter((c) => c >= startMs);
    if (validCandidates.length === 1) {
      return { ok: true, epochMs: validCandidates[0] };
    }
    if (validCandidates.length === 2) {
      const pick =
        validCandidates[0] - startMs <= validCandidates[1] - startMs
          ? validCandidates[0]
          : validCandidates[1];
      return { ok: true, epochMs: pick };
    }
    // Both before start (e.g. start was 11pm and user entered 1am next day? Let validation catch end < start)
    const pick =
      Math.abs(amCandidate - startMs) <= Math.abs(pmCandidate - startMs)
        ? amCandidate
        : pmCandidate;
    return { ok: true, epochMs: pick };
  }

  // Start time: if editing today, pick closest to current clock (just like Time.xlsm);
  // if editing a past/future date without a reference, prefer typical workday hours (7 AM – 6:59 PM)
  const todayKey = toDateKey(nowMs);
  if (options.dateKey === todayKey) {
    const pick =
      Math.abs(amCandidate - nowMs) <= Math.abs(pmCandidate - nowMs)
        ? amCandidate
        : pmCandidate;
    return { ok: true, epochMs: pick };
  }

  // Past/future date heuristic: 7..11 => AM (7am..11am), 12 => 12pm, 1..6 => PM (1pm..6pm)
  const workdayPick = hours >= 7 && hours <= 11 ? amCandidate : pmCandidate;
  return { ok: true, epochMs: workdayPick };
}

export interface StaleTimerInfo {
  crossedMidnight: boolean;
  elapsedSeconds: number;
  suggestedStopMs: number;
}

/**
 * Checks if a running entry crossed into a new day or has been running >= 10 hours.
 */
export function getStaleTimerInfo(
  dateKey: string,
  startTimeMs: number,
  nowMs: number = Date.now(),
): StaleTimerInfo | null {
  const todayKey = toDateKey(nowMs);
  const crossedMidnight = dateKey < todayKey;
  const elapsedSeconds = Math.max(0, Math.floor((nowMs - startTimeMs) / 1000));
  const tooLong = elapsedSeconds >= 10 * 3600;

  if (!crossedMidnight && !tooLong) return null;

  const startDate = parseDateKey(dateKey);
  const fivePm = new Date(startDate);
  fivePm.setHours(17, 0, 0, 0);
  const endOfDay = new Date(startDate);
  endOfDay.setHours(23, 59, 0, 0);

  let suggestedStopMs: number;
  if (startTimeMs < fivePm.getTime()) {
    suggestedStopMs = crossedMidnight
      ? fivePm.getTime()
      : Math.min(fivePm.getTime(), nowMs);
  } else {
    suggestedStopMs = Math.min(startTimeMs + 2 * 3600 * 1000, endOfDay.getTime());
    if (!crossedMidnight) {
      suggestedStopMs = Math.min(suggestedStopMs, nowMs);
    }
  }

  return {
    crossedMidnight,
    elapsedSeconds,
    suggestedStopMs: Math.max(startTimeMs, suggestedStopMs),
  };
}


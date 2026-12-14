import type { TimeEntry } from './types';

export interface EntryOverlapInfo {
  overlapSeconds: number;
  conflictingEntryIds: string[];
  /** Suggested new startTimeMs to snap after the preceding overlapping entry */
  snapStartToMs: number | null;
  /** Suggested new endTimeMs to snap before the following overlapping entry */
  snapEndToMs: number | null;
}

/**
 * Detects strictly overlapping completed entries within the same calendar dateKey.
 * Touching blocks (e.g. 9:00-10:00 and 10:00-11:00) do NOT count as overlaps.
 */
export function findEntryOverlaps(entries: TimeEntry[]): Map<string, EntryOverlapInfo> {
  const result = new Map<string, EntryOverlapInfo>();

  const byDate = new Map<string, TimeEntry[]>();
  for (const entry of entries) {
    if (entry.endTimeMs === null || entry.endTimeMs <= entry.startTimeMs) continue;
    const list = byDate.get(entry.dateKey) ?? [];
    list.push(entry);
    byDate.set(entry.dateKey, list);
  }

  for (const dayEntries of byDate.values()) {
    const sorted = [...dayEntries].sort((a, b) => a.startTimeMs - b.startTimeMs);

    for (let i = 0; i < sorted.length; i++) {
      const a = sorted[i];
      const aEnd = a.endTimeMs!;
      let maxOverlapSecs = 0;
      const conflicts: string[] = [];
      let snapStartToMs: number | null = null;
      let snapEndToMs: number | null = null;

      for (let j = 0; j < sorted.length; j++) {
        if (i === j) continue;
        const b = sorted[j];
        const bEnd = b.endTimeMs!;
        const overlapMs = Math.min(aEnd, bEnd) - Math.max(a.startTimeMs, b.startTimeMs);
        // Ignore sub-minute (< 60s) overlaps that display as 0m due to HH:MM rounding
        if (overlapMs >= 60_000) {
          const overlapSecs = Math.round(overlapMs / 1000);
          maxOverlapSecs = Math.max(maxOverlapSecs, overlapSecs);
          conflicts.push(b.id);

          // If b starts <= a.start and ends inside (a.start, a.end), snap a's start to b.end
          if (b.startTimeMs <= a.startTimeMs && bEnd > a.startTimeMs && bEnd < aEnd) {
            if (snapStartToMs === null || bEnd > snapStartToMs) {
              snapStartToMs = bEnd;
            }
          }
          // If b starts inside (a.start, a.end), snap a's end to b.start
          if (b.startTimeMs > a.startTimeMs && b.startTimeMs < aEnd) {
            if (snapEndToMs === null || b.startTimeMs < snapEndToMs) {
              snapEndToMs = b.startTimeMs;
            }
          }
        }
      }

      if (conflicts.length > 0) {
        result.set(a.id, {
          overlapSeconds: maxOverlapSecs,
          conflictingEntryIds: conflicts,
          snapStartToMs,
          snapEndToMs,
        });
      }
    }
  }

  return result;
}

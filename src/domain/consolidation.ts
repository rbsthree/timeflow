import {
  computeEntryExactSeconds,
  roundSecondsToTenths,
} from './timeParser';
import type {
  ConsolidatedProjectRow,
  ConsolidatedTaskCodeRow,
  ConsolidationResult,
  Project,
  RoundingMode,
  TimeEntry,
} from './types';

export interface ConsolidateOptions {
  entries: TimeEntry[];
  projects: Project[];
  roundingMode: RoundingMode;
  /** Optional inclusive date filter */
  startDateKey?: string;
  endDateKey?: string;
  /** If provided, running entries contribute live elapsed seconds up to nowMs */
  includeLiveRunningNowMs?: number | null;
}

/**
 * Consolidates chronological entries by Project and then by Task Code (CCN).
 * For example, P1 -> P2 -> P1 -> P2 collapses into two Project rows (P1 and P2),
 * summing original exact durations before rounding to 0.1 hr (when roundingMode === 'exact_sum_then_round').
 */
export function consolidateEntries(options: ConsolidateOptions): ConsolidationResult {
  const {
    entries,
    projects,
    roundingMode,
    startDateKey,
    endDateKey,
    includeLiveRunningNowMs = null,
  } = options;

  const projectMap = new Map<string, Project>();
  for (const p of projects) {
    projectMap.set(p.id, p);
  }

  const filtered = entries.filter((entry) => {
    if (startDateKey && entry.dateKey < startDateKey) return false;
    if (endDateKey && entry.dateKey > endDateKey) return false;
    return true;
  });

  interface TempTaskBucket {
    taskCodeId: string | null;
    code: string;
    label: string;
    exactSeconds: number;
    segmentRoundedHours: number;
    entries: TimeEntry[];
    hasRunning: boolean;
    runningStartMs: number | null;
  }

  interface TempProjectBucket {
    projectId: string;
    projectName: string;
    projectColor: string;
    exactSeconds: number;
    segmentRoundedHours: number;
    entries: TimeEntry[];
    hasRunning: boolean;
    tasks: Map<string, TempTaskBucket>;
  }

  const grouped = new Map<string, TempProjectBucket>();

  for (const entry of filtered) {
    const project = entry.projectId ? projectMap.get(entry.projectId) : undefined;
    const projectName = project?.name ?? entry.projectNameSnapshot ?? 'Unassigned';
    const projectKey =
      project?.id ??
      (entry.projectId
        ? entry.projectId
        : entry.projectNameSnapshot
          ? `temp:${entry.projectNameSnapshot}`
          : '__unassigned__');
    const projectColor = project?.color ?? '#6474ad';

    let pBucket = grouped.get(projectKey);
    if (!pBucket) {
      pBucket = {
        projectId: projectKey,
        projectName,
        projectColor,
        exactSeconds: 0,
        segmentRoundedHours: 0,
        entries: [],
        hasRunning: false,
        tasks: new Map(),
      };
      grouped.set(projectKey, pBucket);
    }

    const taskCode = entry.taskCodeId
      ? project?.taskCodes.find((tc) => tc.id === entry.taskCodeId)
      : undefined;
    const taskBucketKey =
      entry.taskCodeId ??
      (entry.taskCodeSnapshot ? `temp:${entry.taskCodeSnapshot}` : '__none__');
    let tBucket = pBucket.tasks.get(taskBucketKey);
    if (!tBucket) {
      tBucket = {
        taskCodeId: entry.taskCodeId ?? (entry.taskCodeSnapshot ? taskBucketKey : null),
        code: taskCode?.code ?? entry.taskCodeSnapshot ?? 'No Task Code',
        label: taskCode?.label ?? entry.taskLabelSnapshot ?? '',
        exactSeconds: 0,
        segmentRoundedHours: 0,
        entries: [],
        hasRunning: false,
        runningStartMs: null,
      };
      pBucket.tasks.set(taskBucketKey, tBucket);
    }

    const isRunning = entry.endTimeMs === null;
    const effectiveEnd =
      isRunning && includeLiveRunningNowMs !== null
        ? Math.max(entry.startTimeMs, includeLiveRunningNowMs)
        : entry.endTimeMs;

    const exactSecs = computeEntryExactSeconds(entry.startTimeMs, effectiveEnd);
    const segRounded = roundSecondsToTenths(exactSecs);

    pBucket.exactSeconds += exactSecs;
    pBucket.segmentRoundedHours = Number((pBucket.segmentRoundedHours + segRounded).toFixed(1));
    pBucket.entries.push(entry);
    if (isRunning) pBucket.hasRunning = true;

    tBucket.exactSeconds += exactSecs;
    tBucket.segmentRoundedHours = Number((tBucket.segmentRoundedHours + segRounded).toFixed(1));
    tBucket.entries.push(entry);
    if (isRunning) {
      tBucket.hasRunning = true;
      tBucket.runningStartMs = entry.startTimeMs;
    }
  }

  const projectRows: ConsolidatedProjectRow[] = [];
  let totalExactSeconds = 0;
  let totalSegmentRoundedHours = 0;
  let totalExactRoundedSum = 0;
  let totalEntryCount = 0;
  let hasRunning = false;

  for (const pBucket of grouped.values()) {
    const taskRows: ConsolidatedTaskCodeRow[] = [];
    for (const tBucket of pBucket.tasks.values()) {
      const exactRoundedHours = roundSecondsToTenths(tBucket.exactSeconds);
      const displayHours =
        roundingMode === 'exact_sum_then_round'
          ? exactRoundedHours
          : tBucket.segmentRoundedHours;
      taskRows.push({
        taskCodeId: tBucket.taskCodeId,
        code: tBucket.code,
        label: tBucket.label,
        exactSeconds: tBucket.exactSeconds,
        exactRoundedHours,
        segmentRoundedHours: tBucket.segmentRoundedHours,
        displayHours,
        entries: [...tBucket.entries].sort((a, b) => b.startTimeMs - a.startTimeMs),
        hasRunning: tBucket.hasRunning,
        runningStartMs: tBucket.runningStartMs,
      });
    }

    taskRows.sort((a, b) => {
      if (a.hasRunning !== b.hasRunning) return a.hasRunning ? -1 : 1;
      if (b.exactSeconds !== a.exactSeconds) return b.exactSeconds - a.exactSeconds;
      return a.code.localeCompare(b.code);
    });

    const exactRoundedHours = roundSecondsToTenths(pBucket.exactSeconds);
    const displayHours =
      roundingMode === 'exact_sum_then_round'
        ? exactRoundedHours
        : pBucket.segmentRoundedHours;

    totalExactSeconds += pBucket.exactSeconds;
    totalExactRoundedSum = Number((totalExactRoundedSum + exactRoundedHours).toFixed(1));
    totalSegmentRoundedHours = Number(
      (totalSegmentRoundedHours + pBucket.segmentRoundedHours).toFixed(1),
    );
    totalEntryCount += pBucket.entries.length;
    if (pBucket.hasRunning) hasRunning = true;

    projectRows.push({
      projectId: pBucket.projectId,
      projectName: pBucket.projectName,
      projectColor: pBucket.projectColor,
      exactSeconds: pBucket.exactSeconds,
      exactRoundedHours,
      segmentRoundedHours: pBucket.segmentRoundedHours,
      displayHours,
      entryCount: pBucket.entries.length,
      hasRunning: pBucket.hasRunning,
      taskCodes: taskRows,
      entries: [...pBucket.entries].sort((a, b) => b.startTimeMs - a.startTimeMs),
    });
  }

  projectRows.sort((a, b) => {
    if (a.hasRunning !== b.hasRunning) return a.hasRunning ? -1 : 1;
    if (b.exactSeconds !== a.exactSeconds) return b.exactSeconds - a.exactSeconds;
    return a.projectName.localeCompare(b.projectName);
  });

  // Grand total uses exact sum of all project exact seconds if exact_sum_then_round?
  // Note: when reading consolidated project rows off the screen into a portal, users check that
  // the project rows add up cleanly OR see exact grand total. Wait: if P1=1.24h->1.2h and P2=1.24h->1.2h,
  // total exact is 2.48h -> 2.5h, while sum of consolidated rows is 2.4h. Let's compute both cleanly:
  // totalExactRoundedHours = roundSecondsToTenths(totalExactSeconds), and in displayHours let's use
  // sum of displayed consolidated rows so the bottom Total always matches the column above it!
  const sumOfProjectDisplayHours = Number(
    projectRows.reduce((acc, row) => acc + row.displayHours, 0).toFixed(1),
  );

  return {
    projects: projectRows,
    totalExactSeconds,
    totalExactRoundedHours: roundSecondsToTenths(totalExactSeconds),
    totalSegmentRoundedHours,
    totalDisplayHours: sumOfProjectDisplayHours,
    totalEntryCount,
    hasRunning,
  };
}

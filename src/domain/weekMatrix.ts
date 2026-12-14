import { consolidateEntries } from './consolidation';
import { addDaysToDateKey, getWeekBounds, parseDateKey } from './timeParser';
import type { Project, RoundingMode, TimeEntry } from './types';

export interface WeekDayColumn {
  dateKey: string;
  shortDay: string; // Mon, Tue...
  shortDate: string; // 12/7
  isWeekend: boolean;
}

export interface WeekMatrixTaskRow {
  taskCodeId: string | null;
  code: string;
  label: string;
  byDateKey: Record<string, { displayHours: number; exactSeconds: number }>;
  weekHours: number;
  weekExactSeconds: number;
}

export interface WeekMatrixProjectRow {
  projectId: string;
  projectName: string;
  projectColor: string;
  byDateKey: Record<string, { displayHours: number; exactSeconds: number }>;
  weekHours: number;
  weekExactSeconds: number;
  taskCodes: WeekMatrixTaskRow[];
}

export interface WeekMatrixResult {
  days: WeekDayColumn[];
  projects: WeekMatrixProjectRow[];
  dayTotals: Record<string, { displayHours: number; exactSeconds: number }>;
  grandTotalHours: number;
  grandTotalExactSeconds: number;
}

export function buildWeekMatrix(options: {
  entries: TimeEntry[];
  projects: Project[];
  anchorDateKey: string;
  weekStartsOn: 0 | 1;
  roundingMode: RoundingMode;
  includeLiveRunningNowMs?: number | null;
}): WeekMatrixResult {
  const {
    entries,
    projects,
    anchorDateKey,
    weekStartsOn,
    roundingMode,
    includeLiveRunningNowMs = null,
  } = options;

  const { startKey, endKey } = getWeekBounds(anchorDateKey, weekStartsOn);

  const allSevenDays: WeekDayColumn[] = [];
  for (let i = 0; i < 7; i++) {
    const dk = addDaysToDateKey(startKey, i);
    const d = parseDateKey(dk);
    const dow = d.getDay();
    allSevenDays.push({
      dateKey: dk,
      shortDay: d.toLocaleDateString(undefined, { weekday: 'short' }),
      shortDate: `${d.getMonth() + 1}/${d.getDate()}`,
      isWeekend: dow === 0 || dow === 6,
    });
  }

  const weekSummary = consolidateEntries({
    entries,
    projects,
    roundingMode,
    startDateKey: startKey,
    endDateKey: endKey,
    includeLiveRunningNowMs,
  });

  const daySummaries = new Map<string, ReturnType<typeof consolidateEntries>>();
  for (const day of allSevenDays) {
    daySummaries.set(
      day.dateKey,
      consolidateEntries({
        entries,
        projects,
        roundingMode,
        startDateKey: day.dateKey,
        endDateKey: day.dateKey,
        includeLiveRunningNowMs,
      }),
    );
  }

  // Show Mon-Fri always, and include Sat/Sun only if there is activity on that weekend day
  const visibleDays = allSevenDays.filter((day) => {
    if (!day.isWeekend) return true;
    const summary = daySummaries.get(day.dateKey);
    return summary ? summary.totalEntryCount > 0 : false;
  });

  const matrixProjects: WeekMatrixProjectRow[] = weekSummary.projects.map((wProj) => {
    const byDateKey: Record<string, { displayHours: number; exactSeconds: number }> = {};
    for (const day of visibleDays) {
      const ds = daySummaries.get(day.dateKey);
      const dayProj = ds?.projects.find((p) => p.projectId === wProj.projectId);
      byDateKey[day.dateKey] = {
        displayHours: dayProj?.displayHours ?? 0,
        exactSeconds: dayProj?.exactSeconds ?? 0,
      };
    }

    const taskCodes: WeekMatrixTaskRow[] = wProj.taskCodes.map((wTc) => {
      const tcByDate: Record<string, { displayHours: number; exactSeconds: number }> = {};
      for (const day of visibleDays) {
        const ds = daySummaries.get(day.dateKey);
        const dayProj = ds?.projects.find((p) => p.projectId === wProj.projectId);
        const dayTc = dayProj?.taskCodes.find((t) => t.taskCodeId === wTc.taskCodeId);
        tcByDate[day.dateKey] = {
          displayHours: dayTc?.displayHours ?? 0,
          exactSeconds: dayTc?.exactSeconds ?? 0,
        };
      }
      return {
        taskCodeId: wTc.taskCodeId,
        code: wTc.code,
        label: wTc.label,
        byDateKey: tcByDate,
        weekHours: wTc.displayHours,
        weekExactSeconds: wTc.exactSeconds,
      };
    });

    return {
      projectId: wProj.projectId,
      projectName: wProj.projectName,
      projectColor: wProj.projectColor,
      byDateKey,
      weekHours: wProj.displayHours,
      weekExactSeconds: wProj.exactSeconds,
      taskCodes,
    };
  });

  const dayTotals: Record<string, { displayHours: number; exactSeconds: number }> = {};
  for (const day of visibleDays) {
    const ds = daySummaries.get(day.dateKey);
    dayTotals[day.dateKey] = {
      displayHours: ds?.totalDisplayHours ?? 0,
      exactSeconds: ds?.totalExactSeconds ?? 0,
    };
  }

  return {
    days: visibleDays,
    projects: matrixProjects,
    dayTotals,
    grandTotalHours: weekSummary.totalDisplayHours,
    grandTotalExactSeconds: weekSummary.totalExactSeconds,
  };
}

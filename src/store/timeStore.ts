import { addDaysToDateKey, toDateKey } from '../domain/timeParser';
import type { AppData, AppSettings, Project, ProjectGenre, TaskCode, TimeEntry } from '../domain/types';

export const STORAGE_KEY = 'timeflow.app.v1';
export const HISTORY_STORAGE_KEY = 'timeflow.history.v1';
export const MAX_UNDO_STEPS = 80;

export const PROJECT_COLORS = [
  '#6474ad', // Muted Indigo
  '#4e8a70', // Muted Sage
  '#b08349', // Warm Ochre
  '#5682a3', // Steel Blue
  '#a66775', // Dusty Rose
  '#846ba6', // Muted Plum
  '#4f8682', // Slate Teal
  '#9c7857', // Sand
];

const LEGACY_MUTED_MAP: Record<string, string> = {
  '#4f46e5': '#6474ad',
  '#0284c7': '#5682a3',
  '#059669': '#4e8a70',
  '#d97706': '#b08349',
  '#dc2626': '#a66775',
  '#7c3aed': '#846ba6',
  '#0d9488': '#4f8682',
  '#db2777': '#a66775',
};

export function getMutedProjectColor(color?: string): string {
  if (!color) return PROJECT_COLORS[0];
  return LEGACY_MUTED_MAP[color.toLowerCase()] ?? color;
}

export const DEFAULT_SETTINGS: AppSettings = {
  roundingMode: 'exact_sum_then_round',
  timeFormat: '12h',
  autoCloseRunningOnSwitch: true,
  includeLiveTimerInSummary: true,
  theme: 'light',
  weekStartsOn: 1,
};

export function createDefaultData(): AppData {
  return {
    version: 1,
    projects: [],
    entries: [],
    settings: { ...DEFAULT_SETTINGS },
  };
}

export function uid(prefix = 'id'): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID().slice(0, 8)}`;
  }
  return `${prefix}_${Math.random().toString(36).slice(2, 10)}`;
}

export interface HistoryState {
  past: AppData[];
  present: AppData;
  future: AppData[];
  /** Identifies the last change so a burst of similar edits (typing a note) is one undo step */
  coalesceKey?: string;
}

export function cloneData(data: AppData): AppData {
  return JSON.parse(JSON.stringify(data)) as AppData;
}

export function commitChange(
  history: HistoryState,
  updater: (draft: AppData) => AppData,
  coalesceKey?: string,
): HistoryState {
  const next = updater(cloneData(history.present));
  if (coalesceKey && history.coalesceKey === coalesceKey && history.past.length > 0) {
    return { past: history.past, present: next, future: [], coalesceKey };
  }
  const past = [...history.past, cloneData(history.present)];
  if (past.length > MAX_UNDO_STEPS) {
    past.splice(0, past.length - MAX_UNDO_STEPS);
  }
  return {
    past,
    present: next,
    future: [],
    coalesceKey,
  };
}

export function undoHistory(history: HistoryState): HistoryState {
  if (history.past.length === 0) return history;
  const previous = history.past[history.past.length - 1];
  const newPast = history.past.slice(0, -1);
  return {
    past: newPast,
    present: cloneData(previous),
    future: [cloneData(history.present), ...history.future].slice(0, MAX_UNDO_STEPS),
  };
}

export function redoHistory(history: HistoryState): HistoryState {
  if (history.future.length === 0) return history;
  const next = history.future[0];
  const newFuture = history.future.slice(1);
  return {
    past: [...history.past, cloneData(history.present)].slice(-MAX_UNDO_STEPS),
    present: cloneData(next),
    future: newFuture,
  };
}

export const SHORT_DISCARD_MS_ON_SWITCH = 30_000;
export const SHORT_DISCARD_MS_ON_STOP = 15_000;

function hasManualEntryContent(entry: TimeEntry): boolean {
  if (entry.notes.trim() !== '') return true;
  if (entry.projectId === '' && Boolean(entry.projectNameSnapshot)) return true;
  if (entry.taskCodeId === null && Boolean(entry.taskCodeSnapshot)) return true;
  return false;
}

export function switchToProjectTask(
  data: AppData,
  projectId: string,
  taskCodeId: string | null,
  nowMs: number = Date.now(),
): AppData {
  // Prevent duplicate blocks if the exact same project + task code is already running
  const alreadyRunning = data.entries.find(
    (e) =>
      e.endTimeMs === null &&
      e.projectId === projectId &&
      e.taskCodeId === taskCodeId,
  );
  if (alreadyRunning) {
    return data;
  }

  const todayKey = toDateKey(nowMs);
  const nextEntries: TimeEntry[] = [];
  for (const entry of data.entries) {
    if (data.settings.autoCloseRunningOnSwitch && entry.endTimeMs === null) {
      const elapsed = Math.max(0, nowMs - entry.startTimeMs);
      if (elapsed < SHORT_DISCARD_MS_ON_SWITCH && !hasManualEntryContent(entry)) {
        // Auto-discard accidental <30s empty misclick when switching
        continue;
      }
      nextEntries.push({
        ...entry,
        endTimeMs: Math.max(entry.startTimeMs, nowMs),
      });
    } else {
      nextEntries.push(entry);
    }
  }

  const proj = data.projects.find((p) => p.id === projectId);
  const tc = taskCodeId ? proj?.taskCodes.find((t) => t.id === taskCodeId) : undefined;

  const newEntry: TimeEntry = {
    id: uid('ent'),
    dateKey: todayKey,
    projectId,
    taskCodeId,
    projectNameSnapshot: proj?.name,
    taskCodeSnapshot: tc?.code,
    taskLabelSnapshot: tc?.label,
    startTimeMs: nowMs,
    endTimeMs: null,
    notes: '',
    createdAt: nowMs,
  };

  return {
    ...data,
    entries: [newEntry, ...nextEntries],
  };
}

export function stopRunningEntry(
  data: AppData,
  entryId?: string,
  nowMs: number = Date.now(),
): AppData {
  const nextEntries: TimeEntry[] = [];
  for (const entry of data.entries) {
    const target = entryId ? entry.id === entryId : entry.endTimeMs === null;
    if (target && entry.endTimeMs === null) {
      const elapsed = Math.max(0, nowMs - entry.startTimeMs);
      // Only auto-discard accidental <15s empty entries when stopping at current clock
      if (elapsed < SHORT_DISCARD_MS_ON_STOP && !hasManualEntryContent(entry) && nowMs >= entry.startTimeMs) {
        continue;
      }
      nextEntries.push({
        ...entry,
        endTimeMs: Math.max(entry.startTimeMs, nowMs),
      });
    } else {
      nextEntries.push(entry);
    }
  }
  return {
    ...data,
    entries: nextEntries,
  };
}

export function reopenStoppedEntry(data: AppData, entryId: string, nowMs: number = Date.now()): AppData {
  return {
    ...data,
    entries: data.entries.map((entry) => {
      if (entry.id === entryId) {
        return {
          ...entry,
          endTimeMs: null,
        };
      }
      if (data.settings.autoCloseRunningOnSwitch && entry.endTimeMs === null) {
        return {
          ...entry,
          endTimeMs: Math.max(entry.startTimeMs, nowMs),
        };
      }
      return entry;
    }),
  };
}

/**
 * Ends any currently running entry at nowMs (discarding empty <30s accidental clicks)
 * and starts a brand new running entry copying the chosen entry's project, task code,
 * or temporary manual snapshots.
 */
export function startNewFromEntry(
  data: AppData,
  entryId: string,
  nowMs: number = Date.now(),
): AppData {
  const source = data.entries.find((e) => e.id === entryId);
  if (!source || source.endTimeMs === null) return data;

  const alreadyRunningSame = data.entries.find(
    (e) =>
      e.endTimeMs === null &&
      e.projectId === source.projectId &&
      e.taskCodeId === source.taskCodeId &&
      (e.projectNameSnapshot ?? '') === (source.projectNameSnapshot ?? '') &&
      (e.taskCodeSnapshot ?? '') === (source.taskCodeSnapshot ?? ''),
  );
  if (alreadyRunningSame) return data;

  const todayKey = toDateKey(nowMs);
  const nextEntries: TimeEntry[] = [];
  for (const entry of data.entries) {
    if (data.settings.autoCloseRunningOnSwitch && entry.endTimeMs === null) {
      const elapsed = Math.max(0, nowMs - entry.startTimeMs);
      if (elapsed < SHORT_DISCARD_MS_ON_SWITCH && !hasManualEntryContent(entry)) {
        continue;
      }
      nextEntries.push({
        ...entry,
        endTimeMs: Math.max(entry.startTimeMs, nowMs),
      });
    } else {
      nextEntries.push(entry);
    }
  }

  const proj = source.projectId ? data.projects.find((p) => p.id === source.projectId) : undefined;
  const tc =
    source.taskCodeId && proj
      ? proj.taskCodes.find((t) => t.id === source.taskCodeId)
      : undefined;

  const newEntry: TimeEntry = {
    id: uid('ent'),
    dateKey: todayKey,
    projectId: source.projectId,
    taskCodeId: source.taskCodeId,
    projectNameSnapshot: proj?.name ?? source.projectNameSnapshot,
    taskCodeSnapshot: tc?.code ?? source.taskCodeSnapshot,
    taskLabelSnapshot: tc?.label ?? source.taskLabelSnapshot,
    startTimeMs: nowMs,
    endTimeMs: null,
    notes: '',
    createdAt: nowMs,
  };

  return {
    ...data,
    entries: [newEntry, ...nextEntries],
  };
}

/**
 * Updates an entry and, when Start time is adjusted on an entry that seamlessly followed
 * a previous entry (its End time matched old Start within the same minute), updates that
 * previous entry's End time to match so contiguous switches stay synchronized without overlap.
 */
export function applyEntryUpdate(
  data: AppData,
  entryId: string,
  patch: Partial<TimeEntry>,
): { data: AppData; adjustedAdjacentEnd: boolean } {
  const target = data.entries.find((e) => e.id === entryId);
  if (!target) return { data, adjustedAdjacentEnd: false };

  const oldStart = target.startTimeMs;
  const nextStart = patch.startTimeMs;
  const shouldCheckAdjacent = nextStart !== undefined && nextStart !== oldStart;
  let adjustedAdjacentEnd = false;

  const entries = data.entries.map((e) => {
    if (e.id === entryId) {
      const nextProjectId = patch.projectId !== undefined ? patch.projectId : e.projectId;
      const nextTaskCodeId =
        patch.taskCodeId !== undefined ? patch.taskCodeId : e.taskCodeId;
      const proj = nextProjectId
        ? data.projects.find((p) => p.id === nextProjectId)
        : undefined;
      const tc =
        nextTaskCodeId && proj
          ? proj.taskCodes.find((t) => t.id === nextTaskCodeId)
          : undefined;

      const projectNameSnapshot =
        patch.projectNameSnapshot !== undefined
          ? patch.projectNameSnapshot
          : proj
            ? proj.name
            : patch.projectId !== undefined
              ? undefined
              : e.projectNameSnapshot;

      const taskCodeSnapshot =
        patch.taskCodeSnapshot !== undefined
          ? patch.taskCodeSnapshot
          : tc
            ? tc.code
            : patch.taskCodeId !== undefined
              ? undefined
              : e.taskCodeSnapshot;

      const taskLabelSnapshot =
        patch.taskLabelSnapshot !== undefined
          ? patch.taskLabelSnapshot
          : tc
            ? tc.label
            : patch.taskCodeId !== undefined
              ? undefined
              : e.taskLabelSnapshot;

      return {
        ...e,
        ...patch,
        projectNameSnapshot,
        taskCodeSnapshot,
        taskLabelSnapshot,
      };
    }

    if (
      shouldCheckAdjacent &&
      e.dateKey === target.dateKey &&
      e.endTimeMs !== null &&
      Math.abs(e.endTimeMs - oldStart) < 60_000 &&
      nextStart >= e.startTimeMs
    ) {
      adjustedAdjacentEnd = true;
      return {
        ...e,
        endTimeMs: nextStart,
      };
    }

    return e;
  });

  return {
    data: {
      ...data,
      entries,
    },
    adjustedAdjacentEnd,
  };
}

export function insertManualEntry(
  data: AppData,
  options: {
    dateKey: string;
    projectId?: string;
    taskCodeId?: string | null;
    startTimeMs: number;
    endTimeMs: number | null;
    notes?: string;
  },
): AppData {
  const projectId = options.projectId ?? '';
  const proj = projectId ? data.projects.find((p) => p.id === projectId) : undefined;
  const tc =
    options.taskCodeId && proj
      ? proj.taskCodes.find((t) => t.id === options.taskCodeId)
      : undefined;

  const existingEntries =
    options.endTimeMs === null && data.settings.autoCloseRunningOnSwitch
      ? data.entries.map((entry) =>
          entry.endTimeMs === null
            ? { ...entry, endTimeMs: Math.max(entry.startTimeMs, options.startTimeMs) }
            : entry,
        )
      : data.entries;

  const newEntry: TimeEntry = {
    id: uid('ent'),
    dateKey: options.dateKey,
    projectId,
    taskCodeId: options.taskCodeId ?? null,
    projectNameSnapshot: proj?.name,
    taskCodeSnapshot: tc?.code,
    taskLabelSnapshot: tc?.label,
    startTimeMs: options.startTimeMs,
    endTimeMs: options.endTimeMs,
    notes: options.notes ?? '',
    createdAt: Date.now(),
  };

  return {
    ...data,
    entries: [newEntry, ...existingEntries],
  };
}

export function createProject(
  data: AppData,
  input: {
    name: string;
    color?: string;
    pinned?: boolean;
    genres?: Array<{ name: string }>;
    taskCodes?: Array<{ code: string; label?: string; genreId?: string | null }>;
  },
): { data: AppData; project: Project } {
  const color = input.color ?? PROJECT_COLORS[data.projects.length % PROJECT_COLORS.length];
  const genres: ProjectGenre[] = (input.genres ?? []).map((g) => ({
    id: uid('gen'),
    name: g.name.trim(),
    archived: false,
  }));
  const taskCodes: TaskCode[] = (input.taskCodes ?? []).map((tc, idx) => ({
    id: uid('tc'),
    code: tc.code.trim(),
    label: (tc.label ?? '').trim(),
    genreId: tc.genreId ?? null,
    pinned: idx === 0,
    archived: false,
  }));

  const project: Project = {
    id: uid('proj'),
    name: input.name.trim(),
    color,
    pinned: input.pinned ?? true,
    archived: false,
    createdAt: Date.now(),
    genres,
    taskCodes,
  };

  return {
    data: {
      ...data,
      projects: [...data.projects, project],
    },
    project,
  };
}

export function createSampleWorkspace(nowMs: number = Date.now()): AppData {
  const d = new Date(nowMs);
  const at = (h: number, m: number, dayOffset = 0) => {
    const copy = new Date(d);
    copy.setDate(copy.getDate() + dayOffset);
    copy.setHours(h, m, 0, 0);
    return copy.getTime();
  };
  const todayKey = toDateKey(nowMs);
  const yesterdayKey = addDaysToDateKey(todayKey, -1);

  const p1: Project = {
    id: 'proj_alpha',
    name: 'Apollo Portal',
    color: PROJECT_COLORS[0],
    pinned: true,
    archived: false,
    createdAt: nowMs - 86400000,
    taskCodes: [
      { id: 'tc_a1', code: 'ENG-104', label: 'Architecture & API', pinned: true, archived: false },
      { id: 'tc_a2', code: 'ENG-118', label: 'Code Review', pinned: false, archived: false },
    ],
  };

  const p2: Project = {
    id: 'proj_beta',
    name: 'Beacon Ops',
    color: PROJECT_COLORS[2],
    pinned: true,
    archived: false,
    createdAt: nowMs - 86400000,
    genres: [
      { id: 'gen_b1', name: 'Core Operations', archived: false },
      { id: 'gen_b2', name: 'Client Coordination', archived: false },
    ],
    taskCodes: [
      {
        id: 'tc_b1',
        code: 'OPS-201',
        label: 'Daily Triage & Queue Monitoring',
        genreId: 'gen_b1',
        pinned: true,
        archived: false,
      },
      {
        id: 'tc_b2',
        code: 'OPS-215',
        label: 'Client Sync & Escalation Support',
        genreId: 'gen_b2',
        pinned: false,
        archived: false,
      },
    ],
  };

  const p3: Project = {
    id: 'proj_admin',
    name: 'Team & Admin',
    color: PROJECT_COLORS[3],
    pinned: true,
    archived: false,
    createdAt: nowMs - 86400000,
    taskCodes: [
      { id: 'tc_c1', code: 'INT-001', label: 'Standup & Planning', pinned: true, archived: false },
    ],
  };

  // Demonstrates P1 -> P2 -> P1 -> P2 consolidating cleanly into 2 projects (and task codes)
  const entries: TimeEntry[] = [
    {
      id: 'ent_5',
      dateKey: todayKey,
      projectId: p2.id,
      taskCodeId: 'tc_b2',
      startTimeMs: at(13, 30),
      endTimeMs: at(14, 15),
      notes: 'Afternoon stakeholder check-in',
      createdAt: nowMs - 1000,
    },
    {
      id: 'ent_4',
      dateKey: todayKey,
      projectId: p1.id,
      taskCodeId: 'tc_a2',
      startTimeMs: at(11, 20),
      endTimeMs: at(12, 5),
      notes: 'PR review for auth middleware',
      createdAt: nowMs - 2000,
    },
    {
      id: 'ent_3',
      dateKey: todayKey,
      projectId: p2.id,
      taskCodeId: 'tc_b1',
      startTimeMs: at(10, 15),
      endTimeMs: at(11, 20),
      notes: 'Resolved queue alerts',
      createdAt: nowMs - 3000,
    },
    {
      id: 'ent_2',
      dateKey: todayKey,
      projectId: p1.id,
      taskCodeId: 'tc_a1',
      startTimeMs: at(8, 30),
      endTimeMs: at(10, 15),
      notes: 'Drafted endpoint contract',
      createdAt: nowMs - 4000,
    },
    {
      id: 'ent_1',
      dateKey: todayKey,
      projectId: p3.id,
      taskCodeId: 'tc_c1',
      startTimeMs: at(8, 0),
      endTimeMs: at(8, 30),
      notes: 'Morning standup',
      createdAt: nowMs - 5000,
    },
    {
      id: 'ent_y2',
      dateKey: yesterdayKey,
      projectId: p2.id,
      taskCodeId: 'tc_b2',
      startTimeMs: at(14, 0, -1),
      endTimeMs: at(15, 30, -1),
      notes: 'Weekly operations sync',
      createdAt: nowMs - 86400000,
    },
    {
      id: 'ent_y1',
      dateKey: yesterdayKey,
      projectId: p1.id,
      taskCodeId: 'tc_a1',
      startTimeMs: at(9, 0, -1),
      endTimeMs: at(11, 30, -1),
      notes: 'Initial API schema design',
      createdAt: nowMs - 86405000,
    },
  ];

  return {
    version: 1,
    projects: [p1, p2, p3],
    entries,
    settings: { ...DEFAULT_SETTINGS },
  };
}

export function validateImportedData(raw: unknown): AppData | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  if (!Array.isArray(obj.projects) || !Array.isArray(obj.entries)) return null;
  const settingsRaw = (obj.settings && typeof obj.settings === 'object' ? obj.settings : {}) as Record<
    string,
    unknown
  >;

  return {
    version: 1,
    projects: obj.projects as Project[],
    entries: obj.entries as TimeEntry[],
    settings: {
      roundingMode:
        settingsRaw.roundingMode === 'segment_round_then_sum'
          ? 'segment_round_then_sum'
          : 'exact_sum_then_round',
      timeFormat: settingsRaw.timeFormat === '24h' ? '24h' : '12h',
      autoCloseRunningOnSwitch:
        typeof settingsRaw.autoCloseRunningOnSwitch === 'boolean'
          ? settingsRaw.autoCloseRunningOnSwitch
          : true,
      includeLiveTimerInSummary:
        typeof settingsRaw.includeLiveTimerInSummary === 'boolean'
          ? settingsRaw.includeLiveTimerInSummary
          : true,
      theme: settingsRaw.theme === 'dark' ? 'dark' : 'light',
      weekStartsOn: settingsRaw.weekStartsOn === 0 ? 0 : 1,
    },
  };
}

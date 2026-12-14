import { useCallback, useEffect, useState } from 'react';
import type { AppData, AppSettings, Project, TaskCode, TimeEntry } from '../domain/types';
import {
  cloneData,
  commitChange,
  createDefaultData,
  createProject,
  createSampleWorkspace,
  HISTORY_STORAGE_KEY,
  insertManualEntry,
  redoHistory,
  reopenStoppedEntry,
  STORAGE_KEY,
  stopRunningEntry,
  switchToProjectTask,
  uid,
  undoHistory,
  validateImportedData,
  type HistoryState,
} from './timeStore';

function loadInitialHistory(): HistoryState {
  try {
    const histRaw = localStorage.getItem(HISTORY_STORAGE_KEY);
    if (histRaw) {
      const parsed = JSON.parse(histRaw) as Partial<HistoryState>;
      const present = validateImportedData(parsed.present);
      if (present) {
        return {
          past: Array.isArray(parsed.past) ? parsed.past : [],
          present,
          future: Array.isArray(parsed.future) ? parsed.future : [],
        };
      }
    }
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const present = validateImportedData(JSON.parse(raw));
      if (present) {
        return { past: [], present, future: [] };
      }
    }
  } catch {
    // Ignore corrupt localStorage and start fresh
  }
  return { past: [], present: createDefaultData(), future: [] };
}

export const BACKUP_META_KEY = 'timeflow.backupMeta.v1';

function loadLastBackupAt(): number | null {
  try {
    const raw = localStorage.getItem(BACKUP_META_KEY);
    const n = raw ? Number(raw) : NaN;
    return Number.isFinite(n) && n > 0 ? n : null;
  } catch {
    return null;
  }
}

export function useTimeStore() {
  const [history, setHistory] = useState<HistoryState>(loadInitialHistory);
  const [lastBackupAt, setLastBackupAt] = useState<number | null>(loadLastBackupAt);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(history.present));
      localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(history));
    } catch {
      // Storage quota or restricted mode fallback
    }
  }, [history]);

  const data = history.present;
  const canUndo = history.past.length > 0;
  const canRedo = history.future.length > 0;

  const undo = useCallback(() => {
    setHistory((h) => undoHistory(h));
  }, []);

  const redo = useCallback(() => {
    setHistory((h) => redoHistory(h));
  }, []);

  const mutate = useCallback((updater: (draft: AppData) => AppData) => {
    setHistory((h) => commitChange(h, updater));
  }, []);

  const switchTask = useCallback(
    (projectId: string, taskCodeId: string | null = null) => {
      mutate((draft) => switchToProjectTask(draft, projectId, taskCodeId, Date.now()));
    },
    [mutate],
  );

  const stopEntry = useCallback(
    (entryId?: string, customEndMs?: number) => {
      mutate((draft) => stopRunningEntry(draft, entryId, customEndMs ?? Date.now()));
    },
    [mutate],
  );

  const recordBackupNow = useCallback(() => {
    const now = Date.now();
    setLastBackupAt(now);
    try {
      localStorage.setItem(BACKUP_META_KEY, String(now));
    } catch {
      // Ignore storage errors
    }
  }, []);

  const reopenEntry = useCallback(
    (entryId: string) => {
      mutate((draft) => reopenStoppedEntry(draft, entryId, Date.now()));
    },
    [mutate],
  );

  const addManualEntry = useCallback(
    (options: {
      dateKey: string;
      projectId?: string;
      taskCodeId?: string | null;
      startTimeMs: number;
      endTimeMs: number | null;
      notes?: string;
    }) => {
      mutate((draft) => insertManualEntry(draft, options));
    },
    [mutate],
  );

  const updateEntry = useCallback(
    (entryId: string, patch: Partial<TimeEntry>) => {
      mutate((draft) => ({
        ...draft,
        entries: draft.entries.map((e) => (e.id === entryId ? { ...e, ...patch } : e)),
      }));
    },
    [mutate],
  );

  const deleteEntry = useCallback(
    (entryId: string) => {
      mutate((draft) => ({
        ...draft,
        entries: draft.entries.filter((e) => e.id !== entryId),
      }));
    },
    [mutate],
  );

  const deleteZeroMinuteEntries = useCallback(
    (dateKey?: string) => {
      mutate((draft) => ({
        ...draft,
        entries: draft.entries.filter((e) => {
          if (e.endTimeMs === null) return true;
          if (dateKey && e.dateKey !== dateKey) return true;
          return e.endTimeMs - e.startTimeMs >= 60_000;
        }),
      }));
    },
    [mutate],
  );

  const addProject = useCallback(
    (input: {
      name: string;
      color?: string;
      pinned?: boolean;
      taskCodes?: Array<{ code: string; label?: string }>;
    }): Project => {
      let created!: Project;
      setHistory((h) =>
        commitChange(h, (draft) => {
          const res = createProject(draft, input);
          created = res.project;
          return res.data;
        }),
      );
      return created;
    },
    [],
  );

  const updateProject = useCallback(
    (projectId: string, patch: Partial<Omit<Project, 'id'>>) => {
      mutate((draft) => ({
        ...draft,
        projects: draft.projects.map((p) => (p.id === projectId ? { ...p, ...patch } : p)),
      }));
    },
    [mutate],
  );

  const deleteProject = useCallback(
    (projectId: string) => {
      mutate((draft) => ({
        ...draft,
        projects: draft.projects.filter((p) => p.id !== projectId),
      }));
    },
    [mutate],
  );

  const addTaskCode = useCallback(
    (projectId: string, input: { code: string; label?: string; pinned?: boolean }): TaskCode => {
      const tc: TaskCode = {
        id: uid('tc'),
        code: input.code.trim(),
        label: (input.label ?? '').trim(),
        pinned: input.pinned ?? false,
        archived: false,
      };
      mutate((draft) => ({
        ...draft,
        projects: draft.projects.map((p) =>
          p.id === projectId ? { ...p, taskCodes: [...p.taskCodes, tc] } : p,
        ),
      }));
      return tc;
    },
    [mutate],
  );

  const updateTaskCode = useCallback(
    (projectId: string, taskCodeId: string, patch: Partial<Omit<TaskCode, 'id'>>) => {
      mutate((draft) => ({
        ...draft,
        projects: draft.projects.map((p) =>
          p.id === projectId
            ? {
                ...p,
                taskCodes: p.taskCodes.map((tc) =>
                  tc.id === taskCodeId ? { ...tc, ...patch } : tc,
                ),
              }
            : p,
        ),
      }));
    },
    [mutate],
  );

  const deleteTaskCode = useCallback(
    (projectId: string, taskCodeId: string) => {
      mutate((draft) => ({
        ...draft,
        projects: draft.projects.map((p) =>
          p.id === projectId
            ? {
                ...p,
                taskCodes: p.taskCodes.filter((tc) => tc.id !== taskCodeId),
              }
            : p,
        ),
        entries: draft.entries.map((e) =>
          e.projectId === projectId && e.taskCodeId === taskCodeId
            ? { ...e, taskCodeId: null }
            : e,
        ),
      }));
    },
    [mutate],
  );

  const updateSettings = useCallback(
    (patch: Partial<AppSettings>) => {
      mutate((draft) => ({
        ...draft,
        settings: { ...draft.settings, ...patch },
      }));
    },
    [mutate],
  );

  const importData = useCallback((imported: AppData) => {
    setHistory((h) => commitChange(h, () => cloneData(imported)));
  }, []);

  const loadSample = useCallback(() => {
    setHistory((h) => commitChange(h, () => createSampleWorkspace(Date.now())));
  }, []);

  const resetAll = useCallback(() => {
    setHistory((h) => commitChange(h, () => createDefaultData()));
  }, []);

  return {
    data,
    canUndo,
    canRedo,
    undo,
    redo,
    switchTask,
    stopEntry,
    reopenEntry,
    addManualEntry,
    updateEntry,
    deleteEntry,
    deleteZeroMinuteEntries,
    addProject,
    updateProject,
    deleteProject,
    addTaskCode,
    updateTaskCode,
    deleteTaskCode,
    updateSettings,
    importData,
    loadSample,
    resetAll,
    lastBackupAt,
    recordBackupNow,
  };
}

import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  AppData,
  AppSettings,
  Project,
  ProjectGenre,
  TaskCode,
  TimeEntry,
} from '../domain/types';
import {
  applyEntryUpdate,
  cloneData,
  commitChange,
  createDefaultData,
  createProject,
  createSampleWorkspace,
  insertManualEntry,
  redoHistory,
  reopenStoppedEntry,
  startNewFromEntry,
  STORAGE_KEY,
  stopRunningEntry,
  switchToProjectTask,
  uid,
  undoHistory,
  type HistoryState,
} from './timeStore';
import { loadHistory, parseSavedData, readSavedJson, saveHistory, serializeData } from './persistence';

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
  const [history, setHistory] = useState<HistoryState>(() => loadHistory());
  const [lastBackupAt, setLastBackupAt] = useState<number | null>(loadLastBackupAt);
  const [saveFailed, setSaveFailed] = useState(false);
  // The workspace JSON this window last read or wrote, to spot changes from other windows
  const syncedJsonRef = useRef<string | null>(null);
  const adoptedRef = useRef<AppData | null>(null);

  useEffect(() => {
    // Already saved by the other window; writing it back could undo a newer change there
    if (history.present === adoptedRef.current) return;
    const ok = saveHistory(history);
    if (ok) syncedJsonRef.current = serializeData(history.present);
    setSaveFailed(!ok);
  }, [history]);

  // Follow changes made in another TimeFlow window instead of overwriting them
  useEffect(() => {
    const adoptSaved = () => {
      const raw = readSavedJson();
      if (!raw || raw === syncedJsonRef.current) return;
      const incoming = parseSavedData(raw);
      if (!incoming) return;
      syncedJsonRef.current = raw;
      adoptedRef.current = incoming;
      setHistory((h) => commitChange(h, () => incoming));
    };
    const onStorage = (e: StorageEvent) => {
      if (e.key === STORAGE_KEY) adoptSaved();
    };
    window.addEventListener('storage', onStorage);
    window.addEventListener('focus', adoptSaved);
    return () => {
      window.removeEventListener('storage', onStorage);
      window.removeEventListener('focus', adoptSaved);
    };
  }, []);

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

  const startNewFromRow = useCallback(
    (entryId: string) => {
      mutate((draft) => startNewFromEntry(draft, entryId, Date.now()));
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

  const updateEntry = useCallback((entryId: string, patch: Partial<TimeEntry>): boolean => {
    let adjustedAdjacentEnd = false;
    const isNoteEdit = Object.keys(patch).join() === 'notes';
    setHistory((h) =>
      commitChange(h, (draft) => {
        const res = applyEntryUpdate(draft, entryId, patch);
        adjustedAdjacentEnd = res.adjustedAdjacentEnd;
        return res.data;
      }, isNoteEdit ? `notes:${entryId}` : undefined),
    );
    return adjustedAdjacentEnd;
  }, []);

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
      mutate((draft) => {
        const target = draft.projects.find((p) => p.id === projectId);
        return {
          ...draft,
          projects: draft.projects.filter((p) => p.id !== projectId),
          entries: draft.entries.map((e) => {
            if (e.projectId !== projectId) return e;
            const tc = e.taskCodeId
              ? target?.taskCodes.find((t) => t.id === e.taskCodeId)
              : undefined;
            return {
              ...e,
              projectNameSnapshot: target?.name ?? e.projectNameSnapshot ?? 'Deleted Project',
              taskCodeSnapshot: tc?.code ?? e.taskCodeSnapshot,
              taskLabelSnapshot: tc?.label ?? e.taskLabelSnapshot,
            };
          }),
        };
      });
    },
    [mutate],
  );

  const reorderProject = useCallback(
    (projectId: string, direction: 'up' | 'down') => {
      mutate((draft) => {
        const idx = draft.projects.findIndex((p) => p.id === projectId);
        if (idx === -1) return draft;
        const nextIdx = direction === 'up' ? idx - 1 : idx + 1;
        if (nextIdx < 0 || nextIdx >= draft.projects.length) return draft;
        const copy = [...draft.projects];
        const [item] = copy.splice(idx, 1);
        copy.splice(nextIdx, 0, item);
        return { ...draft, projects: copy };
      });
    },
    [mutate],
  );

  const reorderTaskCode = useCallback(
    (projectId: string, taskCodeId: string, direction: 'up' | 'down') => {
      mutate((draft) => ({
        ...draft,
        projects: draft.projects.map((p) => {
          if (p.id !== projectId) return p;
          const idx = p.taskCodes.findIndex((tc) => tc.id === taskCodeId);
          if (idx === -1) return p;
          const nextIdx = direction === 'up' ? idx - 1 : idx + 1;
          if (nextIdx < 0 || nextIdx >= p.taskCodes.length) return p;
          const copy = [...p.taskCodes];
          const [item] = copy.splice(idx, 1);
          copy.splice(nextIdx, 0, item);
          return { ...p, taskCodes: copy };
        }),
      }));
    },
    [mutate],
  );

  const addTaskCode = useCallback(
    (
      projectId: string,
      input: { code: string; label?: string; genreId?: string | null; pinned?: boolean },
    ): TaskCode => {
      const tc: TaskCode = {
        id: uid('tc'),
        code: input.code.trim(),
        label: (input.label ?? '').trim(),
        genreId: input.genreId ?? null,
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

  const addGenre = useCallback(
    (projectId: string, input: { name: string }): ProjectGenre => {
      const genre: ProjectGenre = {
        id: uid('gen'),
        name: input.name.trim(),
        archived: false,
      };
      mutate((draft) => ({
        ...draft,
        projects: draft.projects.map((p) =>
          p.id === projectId ? { ...p, genres: [...(p.genres ?? []), genre] } : p,
        ),
      }));
      return genre;
    },
    [mutate],
  );

  const updateGenre = useCallback(
    (projectId: string, genreId: string, patch: Partial<Omit<ProjectGenre, 'id'>>) => {
      mutate((draft) => ({
        ...draft,
        projects: draft.projects.map((p) =>
          p.id === projectId
            ? {
                ...p,
                genres: (p.genres ?? []).map((g) => (g.id === genreId ? { ...g, ...patch } : g)),
              }
            : p,
        ),
      }));
    },
    [mutate],
  );

  const deleteGenre = useCallback(
    (projectId: string, genreId: string) => {
      mutate((draft) => ({
        ...draft,
        projects: draft.projects.map((p) =>
          p.id === projectId
            ? {
                ...p,
                genres: (p.genres ?? []).filter((g) => g.id !== genreId),
                // Move any child codes back to project root so nothing is lost
                taskCodes: p.taskCodes.map((tc) =>
                  tc.genreId === genreId ? { ...tc, genreId: null } : tc,
                ),
              }
            : p,
        ),
      }));
    },
    [mutate],
  );

  const reorderGenre = useCallback(
    (projectId: string, genreId: string, direction: 'up' | 'down') => {
      mutate((draft) => ({
        ...draft,
        projects: draft.projects.map((p) => {
          if (p.id !== projectId) return p;
          const genres = [...(p.genres ?? [])];
          const idx = genres.findIndex((g) => g.id === genreId);
          if (idx === -1) return p;
          const nextIdx = direction === 'up' ? idx - 1 : idx + 1;
          if (nextIdx < 0 || nextIdx >= genres.length) return p;
          const [item] = genres.splice(idx, 1);
          genres.splice(nextIdx, 0, item);
          return { ...p, genres };
        }),
      }));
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
      mutate((draft) => {
        const proj = draft.projects.find((p) => p.id === projectId);
        const tc = proj?.taskCodes.find((t) => t.id === taskCodeId);
        return {
          ...draft,
          projects: draft.projects.map((p) =>
            p.id === projectId
              ? {
                  ...p,
                  taskCodes: p.taskCodes.filter((t) => t.id !== taskCodeId),
                }
              : p,
          ),
          entries: draft.entries.map((e) =>
            e.projectId === projectId && e.taskCodeId === taskCodeId
              ? {
                  ...e,
                  taskCodeSnapshot: tc?.code ?? e.taskCodeSnapshot,
                  taskLabelSnapshot: tc?.label ?? e.taskLabelSnapshot,
                }
              : e,
          ),
        };
      });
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
    startNewFromRow,
    addManualEntry,
    updateEntry,
    deleteEntry,
    deleteZeroMinuteEntries,
    addProject,
    updateProject,
    deleteProject,
    reorderProject,
    addGenre,
    updateGenre,
    deleteGenre,
    reorderGenre,
    addTaskCode,
    updateTaskCode,
    deleteTaskCode,
    reorderTaskCode,
    updateSettings,
    importData,
    loadSample,
    resetAll,
    lastBackupAt,
    saveFailed,
    recordBackupNow,
  };
}

import type { AppData } from '../domain/types';
import {
  createDefaultData,
  HISTORY_STORAGE_KEY,
  STORAGE_KEY,
  validateImportedData,
  type HistoryState,
} from './timeStore';

/**
 * Browsers cap localStorage at about 5M characters. Undo snapshots are full copies of the
 * workspace, so they get a fixed share and can never crowd out the time data itself.
 */
export const MAX_HISTORY_CHARS = 1_500_000;

// Snapshots are never mutated once stored, so each needs serializing only once.
const snapshotJson = new WeakMap<AppData, string>();

function toJson(data: AppData): string {
  let json = snapshotJson.get(data);
  if (json === undefined) {
    json = JSON.stringify(data);
    snapshotJson.set(data, json);
  }
  return json;
}

function parseData(raw: string | null): AppData | null {
  if (!raw) return null;
  try {
    return validateImportedData(JSON.parse(raw));
  } catch {
    return null;
  }
}

export function serializeHistory(history: HistoryState, maxChars = MAX_HISTORY_CHARS): string {
  const present = toJson(history.present);
  let budget = maxChars - present.length;
  const past: string[] = [];
  for (let i = history.past.length - 1; i >= 0; i--) {
    const json = toJson(history.past[i]);
    if (json.length > budget) break;
    budget -= json.length;
    past.unshift(json);
  }
  const future: string[] = [];
  for (const snapshot of history.future) {
    const json = toJson(snapshot);
    if (json.length > budget) break;
    budget -= json.length;
    future.push(json);
  }
  return `{"past":[${past.join(',')}],"present":${present},"future":[${future.join(',')}]}`;
}

/** The saved workspace always wins; undo steps are kept only when they belong to it. */
export function loadHistory(storage: Storage = localStorage): HistoryState {
  try {
    const raw = storage.getItem(STORAGE_KEY);
    const saved = parseData(raw);
    let history: Partial<HistoryState> | null = null;
    try {
      history = JSON.parse(storage.getItem(HISTORY_STORAGE_KEY) ?? 'null');
    } catch {
      // Corrupt undo steps are expendable
    }
    const historyPresent = history ? validateImportedData(history.present) : null;
    const present = saved ?? historyPresent;
    if (present) {
      const belongs = !saved || JSON.stringify(history?.present) === raw;
      return {
        past: belongs && Array.isArray(history?.past) ? history.past : [],
        present,
        future: belongs && Array.isArray(history?.future) ? history.future : [],
      };
    }
  } catch {
    // Storage unavailable: start fresh
  }
  return { past: [], present: createDefaultData(), future: [] };
}

/** Saves the workspace first, dropping undo steps if they are what is filling storage. */
export function saveHistory(history: HistoryState, storage: Storage = localStorage): boolean {
  const json = toJson(history.present);
  try {
    storage.setItem(STORAGE_KEY, json);
  } catch {
    try {
      storage.removeItem(HISTORY_STORAGE_KEY);
      storage.setItem(STORAGE_KEY, json);
    } catch {
      return false;
    }
  }
  try {
    storage.setItem(HISTORY_STORAGE_KEY, serializeHistory(history));
  } catch {
    try {
      storage.removeItem(HISTORY_STORAGE_KEY);
    } catch {
      // Undo steps only; the workspace itself is saved
    }
  }
  return true;
}

export function readSavedJson(): string | null {
  try {
    return localStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
}

export { parseData as parseSavedData, toJson as serializeData };

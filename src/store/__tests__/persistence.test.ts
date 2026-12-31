import { beforeEach, describe, expect, it } from 'vitest';
import { loadHistory, MAX_HISTORY_CHARS, saveHistory } from '../persistence';
import {
  commitChange,
  createSampleWorkspace,
  HISTORY_STORAGE_KEY,
  STORAGE_KEY,
  type HistoryState,
} from '../timeStore';

const start = (): HistoryState => ({ past: [], present: createSampleWorkspace(), future: [] });

const editNote = (h: HistoryState, notes: string, key?: string) =>
  commitChange(h, (d) => ({ ...d, entries: d.entries.map((e, i) => (i ? e : { ...e, notes })) }), key);

/** In-memory Storage that throws like a browser once `limit` characters are used. */
function limitedStorage(limit: number): Storage {
  const map = new Map<string, string>();
  return {
    getItem: (k: string) => map.get(k) ?? null,
    removeItem: (k: string) => void map.delete(k),
    setItem: (k: string, v: string) => {
      let used = v.length;
      for (const [key, value] of map) if (key !== k) used += value.length;
      if (used > limit) throw new Error('QuotaExceededError');
      map.set(k, v);
    },
  } as unknown as Storage;
}

describe('persistence', () => {
  beforeEach(() => localStorage.clear());

  it('round-trips the workspace and its undo steps', () => {
    const h = editNote(start(), 'edited');
    saveHistory(h);
    const loaded = loadHistory();
    expect(loaded.present).toEqual(h.present);
    expect(loaded.past).toHaveLength(1);
  });

  it('prefers the saved workspace over a stale undo history', () => {
    const old = start();
    saveHistory(old);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(editNote(old, 'newest').present));
    const loaded = loadHistory();
    expect(loaded.present.entries[0].notes).toBe('newest');
    expect(loaded.past).toEqual([]);
  });

  it('caps stored undo steps, keeping the most recent', () => {
    let h = start();
    for (let i = 0; i < 10; i++) h = editNote(h, `${i}`.repeat(MAX_HISTORY_CHARS / 4));
    saveHistory(h);
    expect(localStorage.getItem(HISTORY_STORAGE_KEY)!.length).toBeLessThan(MAX_HISTORY_CHARS * 1.01);
    const loaded = loadHistory();
    expect(loaded.past.length).toBeGreaterThan(0);
    expect(loaded.past.at(-1)).toEqual(h.past.at(-1));
  });

  it('drops undo steps rather than lose the workspace when storage is full', () => {
    const h = editNote(start(), 'a note');
    const size = JSON.stringify(h.present).length;
    const storage = limitedStorage(size + 100);
    storage.setItem(HISTORY_STORAGE_KEY, 'x'.repeat(size));
    expect(saveHistory(h, storage)).toBe(true);
    expect(loadHistory(storage).present).toEqual(h.present);
    expect(saveHistory(h, limitedStorage(10))).toBe(false);
  });

  it('treats typing one note as a single undo step', () => {
    let h = start();
    for (const text of ['a', 'ab', 'abc']) h = editNote(h, text, 'notes:1');
    expect(h.past).toHaveLength(1);
    h = editNote(h, 'other', 'notes:2');
    expect(h.past).toHaveLength(2);
  });
});

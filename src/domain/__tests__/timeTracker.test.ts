import { describe, expect, it } from 'vitest';
import { consolidateEntries } from '../consolidation';
import { findEntryOverlaps } from '../overlaps';
import { getStaleTimerInfo, parseTimeInput, roundSecondsToTenths } from '../timeParser';
import { buildWeekMatrix } from '../weekMatrix';
import type { Project, TimeEntry } from '../types';
import {
  applyEntryUpdate,
  commitChange,
  createDefaultData,
  createProject,
  redoHistory,
  reopenStoppedEntry,
  startNewFromEntry,
  stopRunningEntry,
  switchToProjectTask,
  undoHistory,
  type HistoryState,
} from '../../store/timeStore';

describe('roundSecondsToTenths', () => {
  it('rounds up at exactly 3 minutes (180s) and down at 179s', () => {
    expect(roundSecondsToTenths(179)).toBe(0);
    expect(roundSecondsToTenths(180)).toBe(0.1);
    expect(roundSecondsToTenths(540)).toBe(0.2);
    expect(roundSecondsToTenths(3600)).toBe(1.0);
  });
});

describe('parseTimeInput', () => {
  const dateKey = '2026-12-13';

  it('parses compact HMM and explicit suffixes', () => {
    const pm = parseTimeInput('604p', { dateKey, role: 'start' });
    expect(pm.ok).toBe(true);
    if (pm.ok) {
      const d = new Date(pm.epochMs);
      expect(d.getHours()).toBe(18);
      expect(d.getMinutes()).toBe(4);
    }

    const mil = parseTimeInput('18:04', { dateKey, role: 'start' });
    expect(mil.ok).toBe(true);
    if (mil.ok) {
      const d = new Date(mil.epochMs);
      expect(d.getHours()).toBe(18);
      expect(d.getMinutes()).toBe(4);
    }
  });

  it('infers AM/PM for start time closest to current clock on today', () => {
    const nearEvening = new Date(2026, 11, 13, 17, 50, 0, 0).getTime();
    const res = parseTimeInput('604', { dateKey, role: 'start', nowMs: nearEvening });
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(new Date(res.epochMs).getHours()).toBe(18);
    }

    const nearMorning = new Date(2026, 11, 13, 6, 30, 0, 0).getTime();
    const resAm = parseTimeInput('604', { dateKey, role: 'start', nowMs: nearMorning });
    expect(resAm.ok).toBe(true);
    if (resAm.ok) {
      expect(new Date(resAm.epochMs).getHours()).toBe(6);
    }
  });

  it('infers PM for end time when start time is late morning', () => {
    const startMs = new Date(2026, 11, 13, 11, 30, 0, 0).getTime();
    const res = parseTimeInput('105', { dateKey, role: 'end', referenceMs: startMs });
    expect(res.ok).toBe(true);
    if (res.ok) {
      const d = new Date(res.epochMs);
      expect(d.getHours()).toBe(13);
      expect(d.getMinutes()).toBe(5);
    }
  });

  it('rejects invalid times cleanly', () => {
    expect(parseTimeInput('25:00', { dateKey, role: 'start' }).ok).toBe(false);
    expect(parseTimeInput('6:99', { dateKey, role: 'start' }).ok).toBe(false);
    expect(parseTimeInput('', { dateKey, role: 'start' }).ok).toBe(false);
  });
});

describe('consolidateEntries', () => {
  const projects: Project[] = [
    {
      id: 'p1',
      name: 'Project 1',
      color: '#4f46e5',
      pinned: true,
      archived: false,
      createdAt: 1,
      taskCodes: [
        { id: 'c1', code: 'ENG-10', label: 'Build', pinned: true },
        { id: 'c2', code: 'ENG-20', label: 'Review' },
      ],
    },
    {
      id: 'p2',
      name: 'Project 2',
      color: '#059669',
      pinned: true,
      archived: false,
      createdAt: 1,
      taskCodes: [{ id: 'c3', code: 'OPS-01', label: 'Ops', pinned: true }],
    },
  ];

  const t = (h: number, m: number) => new Date(2026, 11, 13, h, m, 0, 0).getTime();

  it('consolidates P1, P2, P1, P2 into 2 projects and sums exact times before rounding', () => {
    // Each P1 block is 32 minutes (0.533h -> segment rounds to 0.5h; sum = 64m = 1.067h -> rounds to 1.1h!)
    const entries: TimeEntry[] = [
      { id: '1', dateKey: '2026-12-13', projectId: 'p1', taskCodeId: 'c1', startTimeMs: t(8, 0), endTimeMs: t(8, 32), notes: '', createdAt: 1 },
      { id: '2', dateKey: '2026-12-13', projectId: 'p2', taskCodeId: 'c3', startTimeMs: t(8, 32), endTimeMs: t(9, 2), notes: '', createdAt: 2 },
      { id: '3', dateKey: '2026-12-13', projectId: 'p1', taskCodeId: 'c1', startTimeMs: t(9, 2), endTimeMs: t(9, 34), notes: '', createdAt: 3 },
      { id: '4', dateKey: '2026-12-13', projectId: 'p2', taskCodeId: 'c3', startTimeMs: t(9, 34), endTimeMs: t(10, 4), notes: '', createdAt: 4 },
    ];

    const exactFirst = consolidateEntries({
      entries,
      projects,
      roundingMode: 'exact_sum_then_round',
    });

    expect(exactFirst.projects).toHaveLength(2);
    const p1Row = exactFirst.projects.find((p) => p.projectId === 'p1')!;
    const p2Row = exactFirst.projects.find((p) => p.projectId === 'p2')!;
    expect(p1Row.entryCount).toBe(2);
    expect(p1Row.exactSeconds).toBe(64 * 60);
    expect(p1Row.displayHours).toBe(1.1);
    expect(p2Row.exactSeconds).toBe(60 * 60);
    expect(p2Row.displayHours).toBe(1.0);
    expect(exactFirst.totalDisplayHours).toBe(2.1);

    const segmentFirst = consolidateEntries({
      entries,
      projects,
      roundingMode: 'segment_round_then_sum',
    });
    const p1Seg = segmentFirst.projects.find((p) => p.projectId === 'p1')!;
    expect(p1Seg.displayHours).toBe(1.0);
  });

  it('consolidates temporary manual entries by projectNameSnapshot and taskCodeSnapshot', () => {
    const entries: TimeEntry[] = [
      { id: 't1', dateKey: '2026-12-13', projectId: '', projectNameSnapshot: 'Ad-hoc Call', taskCodeId: null, taskCodeSnapshot: 'CALL-1', startTimeMs: t(10, 0), endTimeMs: t(10, 30), notes: '', createdAt: 1 },
      { id: 't2', dateKey: '2026-12-13', projectId: '', projectNameSnapshot: 'Ad-hoc Call', taskCodeId: null, taskCodeSnapshot: 'CALL-1', startTimeMs: t(11, 0), endTimeMs: t(11, 30), notes: '', createdAt: 2 },
    ];
    const res = consolidateEntries({
      entries,
      projects: [],
      roundingMode: 'exact_sum_then_round',
    });
    expect(res.projects).toHaveLength(1);
    expect(res.projects[0].projectName).toBe('Ad-hoc Call');
    expect(res.projects[0].displayHours).toBe(1.0);
    expect(res.projects[0].taskCodes[0].code).toBe('CALL-1');
  });
});

describe('timeStore switching and undo/redo', () => {
  it('auto-closes running task on switch and supports undo/redo', () => {
    let history: HistoryState = { past: [], present: createDefaultData(), future: [] };
    let p1Id = '';
    let p2Id = '';

    history = commitChange(history, (d) => {
      const r1 = createProject(d, { name: 'P1' });
      p1Id = r1.project.id;
      const r2 = createProject(r1.data, { name: 'P2' });
      p2Id = r2.project.id;
      return r2.data;
    });

    const t1 = 1_700_000_000_000;
    const t2 = t1 + 30 * 60 * 1000;

    history = commitChange(history, (d) => switchToProjectTask(d, p1Id, null, t1));
    expect(history.present.entries).toHaveLength(1);
    expect(history.present.entries[0].endTimeMs).toBeNull();

    history = commitChange(history, (d) => switchToProjectTask(d, p2Id, null, t2));
    expect(history.present.entries).toHaveLength(2);
    const p1Entry = history.present.entries.find((e) => e.projectId === p1Id)!;
    const p2Entry = history.present.entries.find((e) => e.projectId === p2Id)!;
    expect(p1Entry.endTimeMs).toBe(t2);
    expect(p2Entry.endTimeMs).toBeNull();

    history = undoHistory(history);
    expect(history.present.entries).toHaveLength(1);
    expect(history.present.entries[0].endTimeMs).toBeNull();

    history = redoHistory(history);
    expect(history.present.entries).toHaveLength(2);
  });

  it('reopens an accidentally stopped entry without creating a new block', () => {
    let data = createDefaultData();
    const created = createProject(data, { name: 'P1' });
    data = created.data;
    const t1 = 1_700_000_000_000;
    const t2 = t1 + 600_000;

    data = switchToProjectTask(data, created.project.id, null, t1);
    const entryId = data.entries[0].id;
    data = stopRunningEntry(data, entryId, t2);
    expect(data.entries[0].endTimeMs).toBe(t2);

    data = reopenStoppedEntry(data, entryId, t2 + 5_000);
    expect(data.entries).toHaveLength(1);
    expect(data.entries[0].endTimeMs).toBeNull();
    expect(data.entries[0].startTimeMs).toBe(t1);
  });

  it('ends current running project and starts an old entry as a new running block via startNewFromEntry', () => {
    let data = createDefaultData();
    const r1 = createProject(data, { name: 'P1', taskCodes: [{ code: 'C1' }] });
    const r2 = createProject(r1.data, { name: 'P2', taskCodes: [{ code: 'C2' }] });
    data = r2.data;

    const t1 = 1_700_000_000_000;
    const t2 = t1 + 30 * 60 * 1000;
    const t3 = t2 + 20 * 60 * 1000;

    data = switchToProjectTask(data, r1.project.id, r1.project.taskCodes[0].id, t1);
    const oldP1Id = data.entries[0].id;
    data = switchToProjectTask(data, r2.project.id, r2.project.taskCodes[0].id, t2);
    data = startNewFromEntry(data, oldP1Id, t3);

    expect(data.entries).toHaveLength(3);
    const oldP1 = data.entries.find((e) => e.id === oldP1Id)!;
    const p2Entry = data.entries.find((e) => e.projectId === r2.project.id)!;
    const newP1 = data.entries.find((e) => e.id !== oldP1Id && e.projectId === r1.project.id)!;

    expect(oldP1.startTimeMs).toBe(t1);
    expect(oldP1.endTimeMs).toBe(t2);
    expect(p2Entry.endTimeMs).toBe(t3);
    expect(newP1.startTimeMs).toBe(t3);
    expect(newP1.endTimeMs).toBeNull();
  });

  it('syncs previous contiguous entry End time when current Start time is changed', () => {
    const t = (h: number, m: number) => new Date(2026, 11, 18, h, m, 0, 0).getTime();
    let data = createDefaultData();
    const r1 = createProject(data, { name: 'P1' });
    const r2 = createProject(r1.data, { name: 'P2' });
    data = {
      ...r2.data,
      entries: [
        {
          id: 'gap_old',
          dateKey: '2026-12-18',
          projectId: r1.project.id,
          taskCodeId: null,
          startTimeMs: t(10, 0),
          endTimeMs: t(11, 0),
          notes: '',
          createdAt: 1,
        },
        {
          id: 'prev_block',
          dateKey: '2026-12-18',
          projectId: r1.project.id,
          taskCodeId: null,
          startTimeMs: t(13, 0),
          endTimeMs: t(14, 2),
          notes: '',
          createdAt: 2,
        },
        {
          id: 'curr_block',
          dateKey: '2026-12-18',
          projectId: r2.project.id,
          taskCodeId: null,
          startTimeMs: t(14, 2),
          endTimeMs: null,
          notes: '',
          createdAt: 3,
        },
      ],
    };

    const res = applyEntryUpdate(data, 'curr_block', { startTimeMs: t(14, 0) });
    expect(res.adjustedAdjacentEnd).toBe(true);
    expect(res.data.entries.find((e) => e.id === 'curr_block')?.startTimeMs).toBe(t(14, 0));
    expect(res.data.entries.find((e) => e.id === 'prev_block')?.endTimeMs).toBe(t(14, 0));
    // Unrelated block with gap stays untouched
    expect(res.data.entries.find((e) => e.id === 'gap_old')?.endTimeMs).toBe(t(11, 0));
  });

  it('auto-discards empty misclick entries (<30s on switch, <15s on stop)', () => {
    let data = createDefaultData();
    const r1 = createProject(data, { name: 'P1' });
    const r2 = createProject(r1.data, { name: 'P2' });
    data = r2.data;

    const t1 = 1_700_000_000_000;
    data = switchToProjectTask(data, r1.project.id, null, t1);
    // Switch 5 seconds later -> P1 should be discarded, only P2 remains
    data = switchToProjectTask(data, r2.project.id, null, t1 + 5_000);
    expect(data.entries).toHaveLength(1);
    expect(data.entries[0].projectId).toBe(r2.project.id);

    // Stop P2 4 seconds later -> discarded cleanly
    data = stopRunningEntry(data, data.entries[0].id, t1 + 9_000);
    expect(data.entries).toHaveLength(0);
  });

  it('does not create duplicate running entries when switching to the already running task', () => {
    let data = createDefaultData();
    const r1 = createProject(data, { name: 'P1', taskCodes: [{ code: 'T1' }] });
    data = r1.data;
    const t1 = 1_700_000_000_000;
    data = switchToProjectTask(data, r1.project.id, r1.project.taskCodes[0].id, t1);
    data = switchToProjectTask(data, r1.project.id, r1.project.taskCodes[0].id, t1 + 120_000);
    expect(data.entries).toHaveLength(1);
    expect(data.entries[0].startTimeMs).toBe(t1);
  });
});

describe('findEntryOverlaps', () => {
  const t = (h: number, m: number, s = 0) => new Date(2026, 11, 13, h, m, s, 0).getTime();

  it('ignores touching blocks and sub-minute (<60s) overlaps, and flags >=1m overlaps', () => {
    const entries: TimeEntry[] = [
      { id: 'a', dateKey: '2026-12-13', projectId: 'p1', taskCodeId: null, startTimeMs: t(9, 0), endTimeMs: t(10, 15), notes: '', createdAt: 1 },
      { id: 'b', dateKey: '2026-12-13', projectId: 'p2', taskCodeId: null, startTimeMs: t(10, 0), endTimeMs: t(11, 0), notes: '', createdAt: 2 },
      // Sub-minute overlap (30s within 11:00 minute) should NOT trigger "0m" warning
      { id: 'c', dateKey: '2026-12-13', projectId: 'p1', taskCodeId: null, startTimeMs: t(10, 59, 30), endTimeMs: t(12, 0), notes: '', createdAt: 3 },
    ];
    const overlaps = findEntryOverlaps(entries);
    expect(overlaps.has('c')).toBe(false);
    expect(overlaps.get('a')?.overlapSeconds).toBe(15 * 60);
    expect(overlaps.get('a')?.snapEndToMs).toBe(t(10, 0));
    expect(overlaps.get('b')?.snapStartToMs).toBe(t(10, 15));
  });
});

describe('buildWeekMatrix', () => {
  const projects: Project[] = [
    {
      id: 'p1',
      name: 'Apollo',
      color: '#111111',
      pinned: true,
      archived: false,
      createdAt: 1,
      taskCodes: [{ id: 'c1', code: 'ENG-1', label: 'API', pinned: true }],
    },
  ];

  it('aggregates project and task code hours across Mon-Fri columns', () => {
    const monStart = new Date(2026, 11, 7, 9, 0, 0, 0).getTime();
    const monEnd = new Date(2026, 11, 7, 11, 0, 0, 0).getTime();
    const wedStart = new Date(2026, 11, 9, 13, 0, 0, 0).getTime();
    const wedEnd = new Date(2026, 11, 9, 14, 30, 0, 0).getTime();
    const entries: TimeEntry[] = [
      { id: '1', dateKey: '2026-12-07', projectId: 'p1', taskCodeId: 'c1', startTimeMs: monStart, endTimeMs: monEnd, notes: '', createdAt: 1 },
      { id: '2', dateKey: '2026-12-09', projectId: 'p1', taskCodeId: 'c1', startTimeMs: wedStart, endTimeMs: wedEnd, notes: '', createdAt: 2 },
    ];

    const matrix = buildWeekMatrix({
      entries,
      projects,
      anchorDateKey: '2026-12-09',
      weekStartsOn: 1,
      roundingMode: 'exact_sum_then_round',
    });

    expect(matrix.days).toHaveLength(5);
    expect(matrix.projects[0].byDateKey['2026-12-07'].displayHours).toBe(2.0);
    expect(matrix.projects[0].byDateKey['2026-12-09'].displayHours).toBe(1.5);
    expect(matrix.projects[0].weekHours).toBe(3.5);
    expect(matrix.grandTotalHours).toBe(3.5);
  });
});

describe('getStaleTimerInfo', () => {
  it('flags an entry from yesterday and suggests 5:00 PM on that date', () => {
    const yesterdayStart = new Date(2026, 11, 12, 14, 15, 0, 0).getTime();
    const todayMorning = new Date(2026, 11, 13, 9, 0, 0, 0).getTime();
    const stale = getStaleTimerInfo('2026-12-12', yesterdayStart, todayMorning);
    expect(stale).not.toBeNull();
    expect(stale?.crossedMidnight).toBe(true);
    const suggested = new Date(stale!.suggestedStopMs);
    expect(suggested.getDate()).toBe(12);
    expect(suggested.getHours()).toBe(17);
  });
});

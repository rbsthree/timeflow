import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Play,
  Plus,
  RotateCcw,
  Square,
  Trash2,
} from 'lucide-react';
import { consolidateEntries } from '../domain/consolidation';
import { findEntryOverlaps } from '../domain/overlaps';
import {
  computeEntryExactSeconds,
  formatDateHeading,
  formatDurationExact,
  formatLiveClock,
  formatTimeDisplay,
  parseTimeInput,
  roundSecondsToTenths,
  toDateKey,
} from '../domain/timeParser';
import type { AppSettings, Project, TimeEntry } from '../domain/types';
import { SearchableCombobox, type ComboboxOption } from './SearchableCombobox';

interface TimeLogTableProps {
  entries: TimeEntry[];
  projects: Project[];
  settings: AppSettings;
  nowMs: number;
  highlightedProjectId: string | null;
  highlightedEntryId: string | null;
  onUpdateEntry: (id: string, patch: Partial<TimeEntry>) => void;
  onDeleteEntry: (id: string) => void;
  onDeleteZeroMinuteEntries: (dateKey: string) => void;
  onStopEntry: (id: string) => void;
  onReopenEntry: (id: string) => void;
  onResumeTask: (projectId: string, taskCodeId: string | null) => void;
  onInsertManualEntry: (options: {
    dateKey: string;
    projectId?: string;
    taskCodeId?: string | null;
    startTimeMs: number;
    endTimeMs: number | null;
  }) => void;
  onAddTaskCodeInline: (projectId: string, code: string, label: string) => string;
  onShowToast: (msg: string) => void;
}

type RowCellKey = 'project' | 'taskCode' | 'start' | 'end' | 'notes';

interface TimeCellInputProps {
  valueMs: number | null;
  dateKey: string;
  role: 'start' | 'end';
  referenceMs?: number;
  timeFormat: AppSettings['timeFormat'];
  placeholder?: string;
  inputRef?: (el: HTMLInputElement | null) => void;
  onCommit: (nextMs: number) => void;
  onAdvance?: () => void;
  onClearEnd?: () => void;
  onInvalid: (reason: string) => void;
}

function TimeCellInput({
  valueMs,
  dateKey,
  role,
  referenceMs,
  timeFormat,
  placeholder,
  inputRef,
  onCommit,
  onAdvance,
  onClearEnd,
  onInvalid,
}: TimeCellInputProps) {
  const formatted = formatTimeDisplay(valueMs, timeFormat);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(formatted);

  useEffect(() => {
    if (!editing) {
      setDraft(formatted);
    }
  }, [formatted, editing]);

  const commitDraft = () => {
    setEditing(false);
    const trimmed = draft.trim();
    if (role === 'end' && (trimmed === '' || trimmed.toLowerCase() === 'running') && onClearEnd) {
      onClearEnd();
      return;
    }
    if (!trimmed || trimmed === formatted) {
      setDraft(formatted);
      return;
    }
    const parsed = parseTimeInput(trimmed, { dateKey, role, referenceMs });
    if (!parsed.ok) {
      onInvalid(parsed.reason);
      setDraft(formatted);
      return;
    }
    if (role === 'end' && referenceMs !== undefined && parsed.epochMs < referenceMs) {
      onInvalid('End time cannot be earlier than start time');
      setDraft(formatted);
      return;
    }
    onCommit(parsed.epochMs);
  };

  return (
    <input
      ref={inputRef}
      type="text"
      value={editing ? draft : formatted}
      placeholder={placeholder}
      aria-label={role === 'start' ? 'Start time' : 'End time'}
      onFocus={(e) => {
        setEditing(true);
        setDraft(formatted);
        e.currentTarget.select();
      }}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={commitDraft}
      onKeyDown={(e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          commitDraft();
          if (onAdvance) {
            window.setTimeout(onAdvance, 0);
          } else {
            e.currentTarget.blur();
          }
        } else if (e.key === 'Escape') {
          setEditing(false);
          setDraft(formatted);
          e.currentTarget.blur();
        }
      }}
      className="tabular-nums w-full max-w-[92px] rounded-md border border-transparent bg-transparent px-1.5 py-1 text-[13px] text-neutral-800 outline-none transition hover:border-neutral-200 focus:border-neutral-400 focus:bg-white dark:text-neutral-200 dark:hover:border-neutral-700 dark:focus:border-neutral-500 dark:focus:bg-neutral-800"
    />
  );
}

const LOG_GRID_COLS =
  'md:grid-cols-[minmax(150px,1.2fr)_minmax(185px,1.4fr)_90px_90px_68px_minmax(130px,1.2fr)_92px]';

export function TimeLogTable({
  entries,
  projects,
  settings,
  nowMs,
  highlightedProjectId,
  highlightedEntryId,
  onUpdateEntry,
  onDeleteEntry,
  onDeleteZeroMinuteEntries,
  onStopEntry,
  onReopenEntry,
  onResumeTask,
  onInsertManualEntry,
  onAddTaskCodeInline,
  onShowToast,
}: TimeLogTableProps) {
  const cellRefs = useRef<Map<string, HTMLElement>>(new Map());

  const setCellRef = (entryId: string, col: RowCellKey) => (el: HTMLElement | null) => {
    const key = `${entryId}::${col}`;
    if (el) cellRefs.current.set(key, el);
    else cellRefs.current.delete(key);
  };

  const focusCell = (entryId: string, col: RowCellKey) => {
    const el = cellRefs.current.get(`${entryId}::${col}`);
    el?.focus();
  };

  const projectMap = useMemo(() => new Map(projects.map((p) => [p.id, p])), [projects]);
  const activeProjects = useMemo(() => projects.filter((p) => !p.archived), [projects]);
  const todayKey = toDateKey(nowMs);

  const overlapMap = useMemo(() => findEntryOverlaps(entries), [entries]);

  const groupedByDate = useMemo(() => {
    const map = new Map<string, TimeEntry[]>();
    for (const entry of entries) {
      const list = map.get(entry.dateKey) ?? [];
      list.push(entry);
      map.set(entry.dateKey, list);
    }
    const keys = [...map.keys()].sort((a, b) => b.localeCompare(a));
    return keys.map((dateKey) => {
      const dayEntries = [...(map.get(dateKey) ?? [])].sort((a, b) => {
        if (a.endTimeMs === null && b.endTimeMs !== null) return -1;
        if (a.endTimeMs !== null && b.endTimeMs === null) return 1;
        return b.startTimeMs - a.startTimeMs;
      });
      const daySummary = consolidateEntries({
        entries: dayEntries,
        projects,
        roundingMode: settings.roundingMode,
      });
      const overlapCount = dayEntries.filter((e) => overlapMap.has(e.id)).length;
      const zeroMinCount = dayEntries.filter(
        (e) => e.endTimeMs !== null && e.endTimeMs - e.startTimeMs < 60_000,
      ).length;
      return {
        dateKey,
        entries: dayEntries,
        totalHours: daySummary.totalDisplayHours,
        totalExactSeconds: daySummary.totalExactSeconds,
        overlapCount,
        zeroMinCount,
      };
    });
  }, [entries, projects, settings.roundingMode, overlapMap]);

  const handleInsertAbove = (entry: TimeEntry) => {
    const startMs = entry.startTimeMs - 30 * 60 * 1000;
    onInsertManualEntry({
      dateKey: entry.dateKey,
      projectId: entry.projectId,
      taskCodeId: entry.taskCodeId,
      startTimeMs: startMs,
      endTimeMs: entry.startTimeMs,
    });
  };

  if (entries.length === 0) {
    return (
      <div className="rounded-xl border border-neutral-200 bg-white px-6 py-14 text-center shadow-xs dark:border-neutral-800 dark:bg-neutral-900">
        <p className="text-base font-medium text-neutral-800 dark:text-neutral-200">
          No time entries logged yet
        </p>
        <p className="mt-1 text-sm text-neutral-500 dark:text-neutral-400">
          Click any project above to start a live timer, or log a past block manually.
        </p>
        {activeProjects.length > 0 && (
          <button
            type="button"
            onClick={() => {
              const now = new Date();
              now.setSeconds(0, 0);
              const endMs = now.getTime();
              onInsertManualEntry({
                dateKey: todayKey,
                projectId: activeProjects[0].id,
                taskCodeId: activeProjects[0].taskCodes[0]?.id ?? null,
                startTimeMs: endMs - 30 * 60 * 1000,
                endTimeMs: endMs,
              });
            }}
            className="mt-4 inline-flex items-center gap-1.5 rounded-lg border border-neutral-200 bg-neutral-50 px-3.5 py-2 text-xs font-medium text-neutral-700 transition hover:bg-neutral-100 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-200"
          >
            <Plus className="h-3.5 w-3.5" />
            Log Past Entry
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {groupedByDate.map((day) => (
        <section
          key={day.dateKey}
          className="overflow-hidden rounded-xl border border-neutral-200 bg-white shadow-xs dark:border-neutral-800 dark:bg-neutral-900"
        >
          {/* Day Header */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-neutral-100 bg-neutral-50/80 px-5 py-3 dark:border-neutral-800 dark:bg-neutral-900">
            <div className="flex items-center gap-3">
              <h2 className="text-[13px] font-semibold tracking-wide text-neutral-800 uppercase dark:text-neutral-200">
                {formatDateHeading(day.dateKey, todayKey)}
              </h2>
              {day.overlapCount > 0 && (
                <span className="inline-flex items-center gap-1 rounded-full border border-amber-500/30 bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-800 dark:border-amber-500/30 dark:bg-amber-950/40 dark:text-amber-300">
                  <AlertTriangle className="h-3 w-3" />
                  Overlap detected
                </span>
              )}
              {day.zeroMinCount > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    onDeleteZeroMinuteEntries(day.dateKey);
                    onShowToast(`Cleared ${day.zeroMinCount} zero-minute ${day.zeroMinCount === 1 ? 'entry' : 'entries'}`);
                  }}
                  className="inline-flex items-center gap-1 rounded-full border border-neutral-200 bg-white px-2.5 py-0.5 text-[11px] font-medium text-neutral-600 transition hover:bg-neutral-100 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-300 dark:hover:bg-neutral-700"
                >
                  Clear 0m ({day.zeroMinCount})
                </button>
              )}
            </div>
            <div className="tabular-nums flex items-center gap-2.5 text-xs">
              <button
                type="button"
                onClick={() => {
                  const latest = day.entries[0];
                  const endMs = latest
                    ? latest.endTimeMs ?? latest.startTimeMs
                    : new Date(`${day.dateKey}T09:30:00`).getTime();
                  onInsertManualEntry({
                    dateKey: day.dateKey,
                    projectId: latest?.projectId ?? activeProjects[0]?.id,
                    taskCodeId: latest?.taskCodeId ?? null,
                    startTimeMs: endMs - 30 * 60 * 1000,
                    endTimeMs: endMs,
                  });
                }}
                title="Insert a past 30-minute block on this date to edit manually"
                className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-medium text-neutral-400 transition hover:bg-neutral-200/70 hover:text-neutral-800 dark:text-neutral-500 dark:hover:bg-neutral-800 dark:hover:text-neutral-200"
              >
                <Plus className="h-3 w-3" />
                Log past
              </button>
              <span className="text-neutral-400 dark:text-neutral-500">
                {formatDurationExact(day.totalExactSeconds)}
              </span>
              <span className="rounded-md bg-neutral-200/70 px-2.5 py-0.5 text-[13px] font-semibold text-neutral-900 dark:bg-neutral-800 dark:text-neutral-100">
                {day.totalHours.toFixed(1)} hrs
              </span>
            </div>
          </div>

          <div className="overflow-x-auto">
            <div className="min-w-[780px]">
              {/* Column Subheader */}
              <div
                className={`hidden grid-cols-1 items-center gap-2.5 border-b border-neutral-100 px-5 py-2 text-xs font-medium text-neutral-400 md:grid ${LOG_GRID_COLS} dark:border-neutral-800/80 dark:text-neutral-500`}
              >
                <span>Project</span>
                <span>Task Code</span>
                <span>Start</span>
                <span>End</span>
                <span className="text-right">Hours</span>
                <span>Notes</span>
                <span className="sr-only">Actions</span>
              </div>

              {/* Entries */}
              <div className="divide-y divide-neutral-100 dark:divide-neutral-800/80">
                {day.entries.map((entry) => {
                  const project = projectMap.get(entry.projectId);
                  const projectCodes = project
                    ? project.taskCodes.filter(
                        (tc) => !tc.archived || tc.id === entry.taskCodeId,
                      )
                    : [];
                  const isRunning = entry.endTimeMs === null;
                  const exactSecs = isRunning
                    ? Math.max(0, Math.floor((nowMs - entry.startTimeMs) / 1000))
                    : computeEntryExactSeconds(entry.startTimeMs, entry.endTimeMs);
                  const tenths = roundSecondsToTenths(exactSecs);
                  const isHighlighted =
                    highlightedEntryId === entry.id ||
                    (highlightedProjectId !== null && highlightedProjectId === entry.projectId);
                  const overlap = overlapMap.get(entry.id);

                  const rowProjectOptions: ComboboxOption[] = projects
                    .filter((p) => !p.archived || p.id === entry.projectId)
                    .map((p) => ({
                      value: p.id,
                      label: p.name,
                      colorDot: isRunning && p.id === entry.projectId ? '#10b981' : p.color,
                    }));

                  const rowTaskCodeOptions: ComboboxOption[] = projectCodes.map((tc) => ({
                    value: tc.id,
                    label: tc.code,
                    sublabel: tc.label || undefined,
                  }));

                  return (
                    <div
                      key={entry.id}
                      onKeyDown={(e) => {
                        if (e.shiftKey && e.key === 'Enter') {
                          e.preventDefault();
                          handleInsertAbove(entry);
                        }
                      }}
                      className={`group relative px-5 py-2.5 transition ${
                        isHighlighted
                          ? 'bg-neutral-100 dark:bg-neutral-800/90'
                          : overlap
                            ? 'bg-amber-50/40 dark:bg-amber-950/15'
                            : isRunning
                              ? 'bg-emerald-50/50 dark:bg-emerald-950/20'
                              : 'hover:bg-neutral-50 dark:hover:bg-neutral-800/40'
                      }`}
                    >
                      <div className={`grid grid-cols-1 items-center gap-2.5 ${LOG_GRID_COLS}`}>
                        {/* Project Searchable Combobox */}
                        <div className="min-w-0">
                          <SearchableCombobox
                            buttonRef={setCellRef(entry.id, 'project')}
                            ariaLabel="Project"
                            value={entry.projectId}
                            options={rowProjectOptions}
                            placeholder={project?.name ?? 'Unknown Project'}
                            searchPlaceholder="Filter projects…"
                            onChange={(nextPid) => {
                              const nextProj = projectMap.get(nextPid);
                              const defaultTc =
                                nextProj?.taskCodes.find((t) => !t.archived && t.pinned) ??
                                nextProj?.taskCodes.find((t) => !t.archived) ??
                                null;
                              onUpdateEntry(entry.id, {
                                projectId: nextPid,
                                taskCodeId: defaultTc?.id ?? null,
                              });
                            }}
                            onSelectedAdvance={() => focusCell(entry.id, 'taskCode')}
                            className="font-medium text-neutral-900 dark:text-neutral-100"
                          />
                        </div>

                        {/* Task Code (CCN) Searchable Combobox + Inline Create */}
                        <div className="min-w-0">
                          <SearchableCombobox
                            buttonRef={setCellRef(entry.id, 'taskCode')}
                            ariaLabel="Task code"
                            value={entry.taskCodeId ?? ''}
                            options={rowTaskCodeOptions}
                            allowEmptyOption={{ value: '', label: 'No task code' }}
                            searchPlaceholder="Filter codes…"
                            onChange={(val) => {
                              onUpdateEntry(entry.id, { taskCodeId: val || null });
                            }}
                            onCreateNew={
                              project
                                ? (code, label) => {
                                    const tcId = onAddTaskCodeInline(entry.projectId, code, label);
                                    onUpdateEntry(entry.id, { taskCodeId: tcId });
                                  }
                                : undefined
                            }
                            onSelectedAdvance={() => focusCell(entry.id, 'start')}
                            className="text-neutral-600 dark:text-neutral-300"
                          />
                        </div>

                        {/* Start Time */}
                        <div className="min-w-0">
                          <TimeCellInput
                            inputRef={setCellRef(entry.id, 'start')}
                            valueMs={entry.startTimeMs}
                            dateKey={entry.dateKey}
                            role="start"
                            timeFormat={settings.timeFormat}
                            onCommit={(nextStartMs) => {
                              if (entry.endTimeMs !== null && nextStartMs > entry.endTimeMs) {
                                onShowToast(
                                  'Start time adjusted past End time — please update End time',
                                );
                                onUpdateEntry(entry.id, {
                                  startTimeMs: nextStartMs,
                                  endTimeMs: nextStartMs,
                                });
                              } else {
                                onUpdateEntry(entry.id, { startTimeMs: nextStartMs });
                              }
                            }}
                            onAdvance={() =>
                              focusCell(entry.id, isRunning ? 'notes' : 'end')
                            }
                            onInvalid={onShowToast}
                          />
                        </div>

                        {/* End Time */}
                        <div className="min-w-0">
                          {isRunning ? (
                            <button
                              type="button"
                              onClick={() => onStopEntry(entry.id)}
                              title="Stop timer now"
                              className="inline-flex items-center gap-1 rounded-md bg-emerald-100 px-2.5 py-1 text-xs font-medium text-emerald-800 transition hover:bg-emerald-200 dark:bg-emerald-900/60 dark:text-emerald-200 dark:hover:bg-emerald-900"
                            >
                              <Square className="h-2.5 w-2.5 fill-current" />
                              Stop
                            </button>
                          ) : (
                            <TimeCellInput
                              inputRef={setCellRef(entry.id, 'end')}
                              valueMs={entry.endTimeMs}
                              dateKey={entry.dateKey}
                              role="end"
                              referenceMs={entry.startTimeMs}
                              timeFormat={settings.timeFormat}
                              placeholder="End"
                              onCommit={(nextEndMs) => {
                                onUpdateEntry(entry.id, { endTimeMs: nextEndMs });
                              }}
                              onAdvance={() => focusCell(entry.id, 'notes')}
                              onClearEnd={() => onReopenEntry(entry.id)}
                              onInvalid={onShowToast}
                            />
                          )}
                        </div>

                        {/* Protected Hours Column */}
                        <div
                          className="tabular-nums text-right text-[13px]"
                          title={
                            isRunning
                              ? 'Currently running'
                              : `Exact: ${formatDurationExact(exactSecs)} (${exactSecs}s)`
                          }
                        >
                          {isRunning ? (
                            <span className="font-medium text-emerald-600 dark:text-emerald-400">
                              {formatLiveClock(exactSecs)}
                            </span>
                          ) : (
                            <span className="font-semibold text-neutral-900 dark:text-neutral-100">
                              {tenths.toFixed(1)}
                            </span>
                          )}
                        </div>

                        {/* Notes */}
                        <div className="min-w-0">
                          <input
                            ref={setCellRef(entry.id, 'notes')}
                            type="text"
                            value={entry.notes}
                            placeholder="Notes…"
                            aria-label="Entry notes"
                            onChange={(e) => onUpdateEntry(entry.id, { notes: e.target.value })}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' && !e.shiftKey) {
                                e.preventDefault();
                                e.currentTarget.blur();
                              }
                            }}
                            className="w-full min-w-0 rounded-md border border-transparent bg-transparent px-1.5 py-1 text-[13px] text-neutral-600 placeholder-neutral-300 outline-none transition hover:border-neutral-200 focus:border-neutral-400 focus:bg-white dark:text-neutral-300 dark:placeholder-neutral-600 dark:hover:border-neutral-700 dark:focus:border-neutral-500 dark:focus:bg-neutral-800"
                          />
                        </div>

                        {/* Row Actions (quiet until hover/focus) */}
                        <div className="flex shrink-0 items-center justify-end gap-0.5 text-neutral-400 opacity-0 transition group-hover:opacity-100 group-focus-within:opacity-100 dark:text-neutral-500">
                          {!isRunning && (
                            <>
                              <button
                                type="button"
                                onClick={() => onReopenEntry(entry.id)}
                                title="Resume this block (reopen timer)"
                                className="rounded p-1.5 hover:bg-neutral-200/70 hover:text-neutral-900 dark:hover:bg-neutral-700 dark:hover:text-white"
                              >
                                <RotateCcw className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => onResumeTask(entry.projectId, entry.taskCodeId)}
                                title="Start a new block with this project & code"
                                className="rounded p-1.5 hover:bg-neutral-200/70 hover:text-neutral-900 dark:hover:bg-neutral-700 dark:hover:text-white"
                              >
                                <Play className="h-3.5 w-3.5" />
                              </button>
                            </>
                          )}
                          <button
                            type="button"
                            onClick={() => onDeleteEntry(entry.id)}
                            title="Delete entry"
                            className="rounded p-1.5 hover:bg-rose-100 hover:text-rose-600 dark:hover:bg-rose-950/60 dark:hover:text-rose-400"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>

                      {/* Overlap Warning + 1-Click Snap */}
                      {overlap && (
                        <div className="mt-1.5 flex flex-wrap items-center gap-2 pl-2 text-[11px] text-amber-800 dark:text-amber-300">
                          <span className="inline-flex items-center gap-1 font-medium">
                            <AlertTriangle className="h-3 w-3" />
                            Overlaps another block by {formatDurationExact(overlap.overlapSeconds)}
                          </span>
                          {overlap.snapStartToMs !== null && (
                            <button
                              type="button"
                              onClick={() => {
                                onUpdateEntry(entry.id, { startTimeMs: overlap.snapStartToMs! });
                                onShowToast('Snapped Start time to remove overlap');
                              }}
                              className="rounded border border-amber-400/50 bg-amber-100/80 px-2 py-0.5 font-medium text-amber-900 transition hover:bg-amber-200 dark:border-amber-500/40 dark:bg-amber-900/40 dark:text-amber-200"
                            >
                              Snap Start to{' '}
                              {formatTimeDisplay(overlap.snapStartToMs, settings.timeFormat)}
                            </button>
                          )}
                          {overlap.snapEndToMs !== null && (
                            <button
                              type="button"
                              onClick={() => {
                                onUpdateEntry(entry.id, { endTimeMs: overlap.snapEndToMs! });
                                onShowToast('Snapped End time to remove overlap');
                              }}
                              className="rounded border border-amber-400/50 bg-amber-100/80 px-2 py-0.5 font-medium text-amber-900 transition hover:bg-amber-200 dark:border-amber-500/40 dark:bg-amber-900/40 dark:text-amber-200"
                            >
                              Snap End to{' '}
                              {formatTimeDisplay(overlap.snapEndToMs, settings.timeFormat)}
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </section>
      ))}
    </div>
  );
}

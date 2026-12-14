import { useEffect, useMemo, useState } from 'react';
import {
  CornerDownLeft,
  Play,
  Plus,
  RotateCcw,
  Square,
  Trash2,
} from 'lucide-react';
import { consolidateEntries } from '../domain/consolidation';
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

interface TimeLogTableProps {
  entries: TimeEntry[];
  projects: Project[];
  settings: AppSettings;
  nowMs: number;
  highlightedProjectId: string | null;
  highlightedEntryId: string | null;
  onUpdateEntry: (id: string, patch: Partial<TimeEntry>) => void;
  onDeleteEntry: (id: string) => void;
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

interface TimeCellInputProps {
  valueMs: number | null;
  dateKey: string;
  role: 'start' | 'end';
  referenceMs?: number;
  timeFormat: AppSettings['timeFormat'];
  placeholder?: string;
  onCommit: (nextMs: number) => void;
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
  onCommit,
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
          e.currentTarget.blur();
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
  'md:grid-cols-[minmax(140px,1.15fr)_minmax(175px,1.4fr)_86px_86px_68px_minmax(110px,1.1fr)_124px]';

export function TimeLogTable({
  entries,
  projects,
  settings,
  nowMs,
  highlightedProjectId,
  highlightedEntryId,
  onUpdateEntry,
  onDeleteEntry,
  onStopEntry,
  onReopenEntry,
  onResumeTask,
  onInsertManualEntry,
  onAddTaskCodeInline,
  onShowToast,
}: TimeLogTableProps) {
  const [inlineAddForEntryId, setInlineAddForEntryId] = useState<string | null>(null);
  const [newCodeText, setNewCodeText] = useState('');
  const [newCodeLabel, setNewCodeLabel] = useState('');

  const projectMap = useMemo(() => new Map(projects.map((p) => [p.id, p])), [projects]);
  const activeProjects = useMemo(() => projects.filter((p) => !p.archived), [projects]);
  const todayKey = toDateKey(nowMs);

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
      return {
        dateKey,
        entries: dayEntries,
        totalHours: daySummary.totalDisplayHours,
        totalExactSeconds: daySummary.totalExactSeconds,
      };
    });
  }, [entries, projects, settings.roundingMode]);

  const handleInsertAbove = (entry: TimeEntry) => {
    const defaultStart = Math.max(entry.startTimeMs - 30 * 60 * 1000, entry.startTimeMs);
    onInsertManualEntry({
      dateKey: entry.dateKey,
      projectId: entry.projectId,
      taskCodeId: entry.taskCodeId,
      startTimeMs: defaultStart,
      endTimeMs: defaultStart,
    });
  };

  if (entries.length === 0) {
    return (
      <div className="rounded-xl border border-neutral-200 bg-white px-6 py-14 text-center shadow-xs dark:border-neutral-800 dark:bg-neutral-900">
        <p className="text-base font-medium text-neutral-800 dark:text-neutral-200">
          No time entries logged yet
        </p>
        <p className="mt-1 text-sm text-neutral-500 dark:text-neutral-400">
          Click a project pill above, search with Ctrl+K, or add a manual entry to begin your log.
        </p>
        {activeProjects.length > 0 && (
          <button
            type="button"
            onClick={() => {
              const now = new Date();
              now.setSeconds(0, 0);
              onInsertManualEntry({
                dateKey: todayKey,
                projectId: activeProjects[0].id,
                taskCodeId: activeProjects[0].taskCodes[0]?.id ?? null,
                startTimeMs: now.getTime(),
                endTimeMs: now.getTime(),
              });
            }}
            className="mt-4 inline-flex items-center gap-1.5 rounded-lg border border-neutral-200 bg-neutral-50 px-3.5 py-2 text-xs font-medium text-neutral-700 transition hover:bg-neutral-100 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-200"
          >
            <Plus className="h-3.5 w-3.5" />
            Add Manual Entry for Today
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
          <div className="flex items-center justify-between border-b border-neutral-100 bg-neutral-50/80 px-5 py-3 dark:border-neutral-800 dark:bg-neutral-900">
            <div className="flex items-center gap-3">
              <h2 className="text-[13px] font-semibold tracking-wide text-neutral-800 uppercase dark:text-neutral-200">
                {formatDateHeading(day.dateKey, todayKey)}
              </h2>
              <button
                type="button"
                onClick={() => {
                  const latest = day.entries[0];
                  const baseMs = latest
                    ? latest.endTimeMs ?? latest.startTimeMs
                    : new Date(`${day.dateKey}T09:00:00`).getTime();
                  onInsertManualEntry({
                    dateKey: day.dateKey,
                    projectId: latest?.projectId ?? activeProjects[0]?.id,
                    taskCodeId: latest?.taskCodeId ?? null,
                    startTimeMs: baseMs,
                    endTimeMs: baseMs,
                  });
                }}
                title="Add manual entry on this date"
                className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-xs font-medium text-neutral-500 transition hover:bg-neutral-200/70 hover:text-neutral-900 dark:text-neutral-400 dark:hover:bg-neutral-800 dark:hover:text-neutral-100"
              >
                <Plus className="h-3.5 w-3.5" />
                Add
              </button>
            </div>
            <div className="tabular-nums flex items-center gap-2.5 text-xs">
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
                <span>Task Code (CCN)</span>
                <span>Start</span>
                <span>End</span>
                <span className="text-right">Hours</span>
                <span>Notes</span>
                <span className="text-right">Actions</span>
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

                  return (
                    <div
                      key={entry.id}
                      onKeyDown={(e) => {
                        if (e.shiftKey && e.key === 'Enter') {
                          e.preventDefault();
                          handleInsertAbove(entry);
                        }
                      }}
                      className={`group relative grid grid-cols-1 items-center gap-2.5 px-5 py-2.5 transition ${LOG_GRID_COLS} ${
                        isHighlighted
                          ? 'bg-neutral-100 dark:bg-neutral-800/90'
                          : isRunning
                            ? 'bg-emerald-50/50 dark:bg-emerald-950/20'
                            : 'hover:bg-neutral-50 dark:hover:bg-neutral-800/40'
                      }`}
                    >
                      {/* Project Selector */}
                      <div className="flex min-w-0 items-center gap-2">
                        <span
                          className={`h-2.5 w-2.5 shrink-0 rounded-full ${isRunning ? 'animate-pulse' : ''}`}
                          style={{
                            backgroundColor: isRunning
                              ? '#10b981'
                              : project?.color ?? '#737373',
                          }}
                        />
                        <select
                          aria-label="Project"
                          value={entry.projectId}
                          onChange={(e) => {
                            const nextProj = projectMap.get(e.target.value);
                            const defaultTc =
                              nextProj?.taskCodes.find((t) => !t.archived && t.pinned) ??
                              nextProj?.taskCodes.find((t) => !t.archived) ??
                              null;
                            onUpdateEntry(entry.id, {
                              projectId: e.target.value,
                              taskCodeId: defaultTc?.id ?? null,
                            });
                          }}
                          className="min-w-0 flex-1 truncate rounded-md border border-transparent bg-transparent py-1 pr-1 text-[13px] font-medium text-neutral-900 outline-none transition hover:border-neutral-200 focus:border-neutral-400 focus:bg-white dark:text-neutral-100 dark:hover:border-neutral-700 dark:focus:border-neutral-500 dark:focus:bg-neutral-800"
                        >
                          {!project && <option value={entry.projectId}>Unknown Project</option>}
                          {projects
                            .filter((p) => !p.archived || p.id === entry.projectId)
                            .map((p) => (
                              <option key={p.id} value={p.id}>
                                {p.name}
                              </option>
                            ))}
                        </select>
                      </div>

                      {/* Task Code (CCN) Selector + Inline Add */}
                      <div className="min-w-0">
                        {inlineAddForEntryId === entry.id ? (
                          <div className="flex items-center gap-1">
                            <input
                              type="text"
                              autoFocus
                              value={newCodeText}
                              onChange={(e) => setNewCodeText(e.target.value)}
                              placeholder="Code"
                              className="w-20 rounded border border-neutral-400 bg-white px-1.5 py-1 text-xs text-neutral-900 outline-none dark:border-neutral-600 dark:bg-neutral-800 dark:text-neutral-100"
                            />
                            <input
                              type="text"
                              value={newCodeLabel}
                              onChange={(e) => setNewCodeLabel(e.target.value)}
                              placeholder="Label"
                              onKeyDown={(e) => {
                                if (e.key === 'Enter' && newCodeText.trim()) {
                                  e.preventDefault();
                                  const tcId = onAddTaskCodeInline(
                                    entry.projectId,
                                    newCodeText,
                                    newCodeLabel,
                                  );
                                  onUpdateEntry(entry.id, { taskCodeId: tcId });
                                  setInlineAddForEntryId(null);
                                  setNewCodeText('');
                                  setNewCodeLabel('');
                                } else if (e.key === 'Escape') {
                                  setInlineAddForEntryId(null);
                                }
                              }}
                              className="min-w-0 flex-1 rounded border border-neutral-300 bg-white px-1.5 py-1 text-xs text-neutral-900 outline-none dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-100"
                            />
                            <button
                              type="button"
                              onClick={() => {
                                if (newCodeText.trim()) {
                                  const tcId = onAddTaskCodeInline(
                                    entry.projectId,
                                    newCodeText,
                                    newCodeLabel,
                                  );
                                  onUpdateEntry(entry.id, { taskCodeId: tcId });
                                }
                                setInlineAddForEntryId(null);
                                setNewCodeText('');
                                setNewCodeLabel('');
                              }}
                              className="rounded bg-neutral-900 px-2 py-1 text-[11px] font-medium text-white dark:bg-neutral-100 dark:text-neutral-900"
                            >
                              OK
                            </button>
                          </div>
                        ) : (
                          <select
                            aria-label="Task code"
                            value={entry.taskCodeId ?? ''}
                            onChange={(e) => {
                              if (e.target.value === '__add_new__') {
                                setInlineAddForEntryId(entry.id);
                                setNewCodeText('');
                                setNewCodeLabel('');
                                return;
                              }
                              onUpdateEntry(entry.id, {
                                taskCodeId: e.target.value || null,
                              });
                            }}
                            className="w-full min-w-0 truncate rounded-md border border-transparent bg-transparent py-1 pr-1 text-[13px] text-neutral-600 outline-none transition hover:border-neutral-200 focus:border-neutral-400 focus:bg-white dark:text-neutral-300 dark:hover:border-neutral-700 dark:focus:border-neutral-500 dark:focus:bg-neutral-800"
                          >
                            <option value="">No task code</option>
                            {projectCodes.map((tc) => (
                              <option key={tc.id} value={tc.id}>
                                {tc.code}
                                {tc.label ? ` — ${tc.label}` : ''}
                              </option>
                            ))}
                            {project && (
                              <option value="__add_new__">+ Add code to {project.name}…</option>
                            )}
                          </select>
                        )}
                      </div>

                      {/* Start Time */}
                      <div className="min-w-0">
                        <TimeCellInput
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
                            valueMs={entry.endTimeMs}
                            dateKey={entry.dateKey}
                            role="end"
                            referenceMs={entry.startTimeMs}
                            timeFormat={settings.timeFormat}
                            placeholder="End"
                            onCommit={(nextEndMs) => {
                              onUpdateEntry(entry.id, { endTimeMs: nextEndMs });
                            }}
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
                          type="text"
                          value={entry.notes}
                          placeholder="Notes…"
                          aria-label="Entry notes"
                          onChange={(e) => onUpdateEntry(entry.id, { notes: e.target.value })}
                          className="w-full min-w-0 rounded-md border border-transparent bg-transparent px-1.5 py-1 text-[13px] text-neutral-600 placeholder-neutral-300 outline-none transition hover:border-neutral-200 focus:border-neutral-400 focus:bg-white dark:text-neutral-300 dark:placeholder-neutral-600 dark:hover:border-neutral-700 dark:focus:border-neutral-500 dark:focus:bg-neutral-800"
                        />
                      </div>

                      {/* Row Actions */}
                      <div className="flex shrink-0 items-center justify-end gap-1 text-neutral-400 transition group-hover:text-neutral-600 dark:text-neutral-500 dark:group-hover:text-neutral-300">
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
                          onClick={() => handleInsertAbove(entry)}
                          title="Insert blank row above (Shift+Enter)"
                          className="rounded p-1.5 hover:bg-neutral-200/70 hover:text-neutral-900 dark:hover:bg-neutral-700 dark:hover:text-white"
                        >
                          <CornerDownLeft className="h-3.5 w-3.5" />
                        </button>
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

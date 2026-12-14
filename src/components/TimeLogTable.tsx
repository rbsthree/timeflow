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
      className="tabular-nums w-[88px] rounded-md border border-transparent bg-transparent px-1.5 py-1 text-[13px] text-slate-700 outline-none transition hover:border-slate-200 focus:border-indigo-400 focus:bg-white dark:text-slate-200 dark:hover:border-slate-700 dark:focus:border-indigo-500 dark:focus:bg-slate-800"
    />
  );
}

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
      <div className="flex h-full min-h-[460px] flex-col items-center justify-center rounded-xl border border-slate-200/90 bg-white px-6 py-16 text-center shadow-xs dark:border-slate-800 dark:bg-slate-900">
        <p className="text-base font-medium text-slate-700 dark:text-slate-200">
          No time entries logged yet
        </p>
        <p className="mt-1.5 max-w-md text-xs text-slate-500 dark:text-slate-400">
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
            className="mt-5 inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-medium text-slate-700 transition hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
          >
            <Plus className="h-3.5 w-3.5" />
            Add Manual Entry for Today
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="flex h-full flex-col justify-between gap-4">
      <div className="space-y-4">
        {groupedByDate.map((day) => (
          <section
            key={day.dateKey}
            className="overflow-hidden rounded-xl border border-slate-200/90 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900"
          >
            {/* Day Header */}
            <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50/70 px-5 py-3 dark:border-slate-800 dark:bg-slate-900/80">
              <div className="flex items-center gap-2.5">
                <h2 className="text-xs font-semibold tracking-wide text-slate-700 uppercase dark:text-slate-200">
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
                  className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-medium text-slate-500 transition hover:bg-slate-200/60 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                >
                  <Plus className="h-3 w-3" />
                  Add
                </button>
              </div>
              <div className="tabular-nums flex items-center gap-2 text-xs">
                <span className="text-slate-400 dark:text-slate-500">
                  {formatDurationExact(day.totalExactSeconds)}
                </span>
                <span className="rounded-md bg-slate-200/70 px-2.5 py-0.5 font-semibold text-slate-800 dark:bg-slate-800 dark:text-slate-100">
                  {day.totalHours.toFixed(1)} hrs
                </span>
              </div>
            </div>

            {/* Column Subheader */}
            <div className="hidden grid-cols-[minmax(150px,1.2fr)_minmax(155px,1.3fr)_92px_92px_74px_minmax(130px,1.4fr)_100px] items-center gap-2 border-b border-slate-100 px-5 py-2 text-[11px] font-medium text-slate-400 md:grid dark:border-slate-800/70 dark:text-slate-500">
              <span>Project</span>
              <span>Task Code (CCN)</span>
              <span>Start</span>
              <span>End</span>
              <span className="text-right">Hours</span>
              <span>Notes</span>
              <span className="text-right">Actions</span>
            </div>

            {/* Entries */}
            <div className="divide-y divide-slate-100 dark:divide-slate-800/70">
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
                    className={`group relative grid grid-cols-1 items-center gap-2 px-5 py-2.5 transition md:grid-cols-[minmax(150px,1.2fr)_minmax(155px,1.3fr)_92px_92px_74px_minmax(130px,1.4fr)_100px] ${
                      isHighlighted
                        ? 'bg-indigo-50/80 dark:bg-indigo-950/35'
                        : isRunning
                          ? 'bg-emerald-50/40 dark:bg-emerald-950/20'
                          : 'hover:bg-slate-50/80 dark:hover:bg-slate-800/40'
                    }`}
                  >
                    {/* Project Selector */}
                    <div className="flex items-center gap-2">
                      <span
                        className={`h-2.5 w-2.5 shrink-0 rounded-full ${isRunning ? 'animate-pulse' : ''}`}
                        style={{
                          backgroundColor: isRunning
                            ? '#10b981'
                            : project?.color ?? '#94a3b8',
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
                        className="w-full truncate rounded-md border border-transparent bg-transparent py-1 pr-1 text-[13px] font-medium text-slate-800 outline-none transition hover:border-slate-200 focus:border-indigo-400 focus:bg-white dark:text-slate-100 dark:hover:border-slate-700 dark:focus:border-indigo-500 dark:focus:bg-slate-800"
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
                    <div>
                      {inlineAddForEntryId === entry.id ? (
                        <div className="flex items-center gap-1">
                          <input
                            type="text"
                            autoFocus
                            value={newCodeText}
                            onChange={(e) => setNewCodeText(e.target.value)}
                            placeholder="Code"
                            className="w-20 rounded border border-indigo-400 bg-white px-1.5 py-0.5 text-xs text-slate-800 outline-none dark:bg-slate-800 dark:text-slate-100"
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
                            className="w-24 rounded border border-slate-300 bg-white px-1.5 py-0.5 text-xs text-slate-800 outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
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
                            className="rounded bg-indigo-600 px-1.5 py-0.5 text-[10px] font-medium text-white"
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
                          className="w-full truncate rounded-md border border-transparent bg-transparent py-1 pr-1 text-[13px] text-slate-600 outline-none transition hover:border-slate-200 focus:border-indigo-400 focus:bg-white dark:text-slate-300 dark:hover:border-slate-700 dark:focus:border-indigo-500 dark:focus:bg-slate-800"
                        >
                          <option value="">No task code</option>
                          {projectCodes.map((tc) => (
                            <option key={tc.id} value={tc.id}>
                              {tc.code}
                              {tc.label ? ` — ${tc.label}` : ''}
                            </option>
                          ))}
                          {project && <option value="__add_new__">+ Add code to {project.name}…</option>}
                        </select>
                      )}
                    </div>

                    {/* Start Time */}
                    <div>
                      <TimeCellInput
                        valueMs={entry.startTimeMs}
                        dateKey={entry.dateKey}
                        role="start"
                        timeFormat={settings.timeFormat}
                        onCommit={(nextStartMs) => {
                          if (entry.endTimeMs !== null && nextStartMs > entry.endTimeMs) {
                            onShowToast('Start time adjusted past End time — please update End time');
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
                    <div>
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
                        <span className="font-semibold text-slate-800 dark:text-slate-100">
                          {tenths.toFixed(1)}
                        </span>
                      )}
                    </div>

                    {/* Notes */}
                    <div>
                      <input
                        type="text"
                        value={entry.notes}
                        placeholder="Notes…"
                        aria-label="Entry notes"
                        onChange={(e) => onUpdateEntry(entry.id, { notes: e.target.value })}
                        className="w-full rounded-md border border-transparent bg-transparent px-1.5 py-1 text-[13px] text-slate-600 placeholder-slate-300 outline-none transition hover:border-slate-200 focus:border-indigo-400 focus:bg-white dark:text-slate-300 dark:placeholder-slate-600 dark:hover:border-slate-700 dark:focus:border-indigo-500 dark:focus:bg-slate-800"
                      />
                    </div>

                    {/* Row Actions (always subtly visible so Resume/Reopen is easy to spot) */}
                    <div className="flex items-center justify-end gap-0.5 text-slate-400 transition group-hover:text-slate-600 dark:text-slate-500 dark:group-hover:text-slate-300">
                      {!isRunning && (
                        <>
                          <button
                            type="button"
                            onClick={() => onReopenEntry(entry.id)}
                            title="Resume this block (reopen timer)"
                            className="rounded p-1.5 hover:bg-indigo-50 hover:text-indigo-600 dark:hover:bg-indigo-950/60 dark:hover:text-indigo-400"
                          >
                            <RotateCcw className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onResumeTask(entry.projectId, entry.taskCodeId)}
                            title="Start a new block with this project & code"
                            className="rounded p-1.5 hover:bg-slate-200/70 hover:text-indigo-600 dark:hover:bg-slate-700 dark:hover:text-indigo-400"
                          >
                            <Play className="h-3.5 w-3.5" />
                          </button>
                        </>
                      )}
                      <button
                        type="button"
                        onClick={() => handleInsertAbove(entry)}
                        title="Insert blank row above (Shift+Enter)"
                        className="rounded p-1.5 hover:bg-slate-200/70 hover:text-slate-700 dark:hover:bg-slate-700 dark:hover:text-slate-200"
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
          </section>
        ))}
      </div>

      {/* Subtle Grounded Footer Hint */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200/70 bg-white/60 px-4 py-2.5 text-[11px] text-slate-400 dark:border-slate-800/80 dark:bg-slate-900/50 dark:text-slate-500">
        <span>
          Tip: Clear an End time or click <strong className="font-medium text-slate-500 dark:text-slate-400">Resume Block</strong> to reopen a stopped entry.
        </span>
        <span>Shift+Enter insert row · Ctrl+Z undo · Auto-saved locally</span>
      </div>
    </div>
  );
}

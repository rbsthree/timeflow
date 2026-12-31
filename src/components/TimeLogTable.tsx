import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertTriangle,
  Play,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import { consolidateEntries } from '../domain/consolidation';
import { findEntryOverlaps } from '../domain/overlaps';
import {
  addDaysToDateKey,
  computeEntryExactSeconds,
  formatDurationExact,
  formatLiveClock,
  formatTimeDisplay,
  parseDateKey,
  parseTimeInput,
  roundSecondsToTenths,
  toDateKey,
} from '../domain/timeParser';
import type { AppSettings, Project, TimeEntry } from '../domain/types';
import { SearchableCombobox, type ComboboxOption } from './SearchableCombobox';

interface TimeLogTableProps {
  scope?: 'today' | 'previous';
  entries: TimeEntry[];
  projects: Project[];
  settings: AppSettings;
  nowMs: number;
  onUpdateEntry: (id: string, patch: Partial<TimeEntry>) => boolean | void;
  onDeleteEntry: (id: string) => void;
  onDeleteZeroMinuteEntries: (dateKey: string) => void;
  onReopenEntry: (id: string) => void;
  onStartNewFromEntry: (id: string) => void;
  onInsertManualEntry: (options: {
    dateKey: string;
    projectId?: string;
    taskCodeId?: string | null;
    startTimeMs: number;
    endTimeMs: number | null;
  }) => void;
  onCreateFirstProject: () => void;
  onLoadSample: () => void;
  onOpenPreviousEntries?: () => void;
  onShowToast: (msg: string, opts?: { undoable?: boolean }) => void;
}

type RowCellKey = 'project' | 'taskCode' | 'start' | 'end' | 'notes';

interface TimeCellInputProps {
  valueMs: number | null;
  dateKey: string;
  role: 'start' | 'end';
  referenceMs?: number;
  timeFormat: AppSettings['timeFormat'];
  placeholder?: string;
  autoFocus?: boolean;
  inputRef?: (el: HTMLInputElement | null) => void;
  onCommit: (nextMs: number) => void;
  onCancel?: () => void;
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
  autoFocus = false,
  inputRef,
  onCommit,
  onCancel,
  onAdvance,
  onClearEnd,
  onInvalid,
}: TimeCellInputProps) {
  const formatted = formatTimeDisplay(valueMs, timeFormat);
  const [editing, setEditing] = useState(autoFocus);
  const [draft, setDraft] = useState(formatted);

  useEffect(() => {
    if (!editing) {
      setDraft(formatted);
    }
  }, [formatted, editing]);

  const commitDraft = () => {
    setEditing(false);
    const trimmed = draft.trim();
    if (role === 'end' && (trimmed === '' || trimmed.toLowerCase() === 'running')) {
      if (valueMs !== null && onClearEnd) {
        onClearEnd();
      } else {
        onCancel?.();
      }
      return;
    }
    if (!trimmed || trimmed === formatted) {
      setDraft(formatted);
      onCancel?.();
      return;
    }
    const parsed = parseTimeInput(trimmed, { dateKey, role, referenceMs });
    if (!parsed.ok) {
      onInvalid(parsed.reason);
      setDraft(formatted);
      onCancel?.();
      return;
    }
    if (role === 'end' && referenceMs !== undefined && parsed.epochMs < referenceMs) {
      onInvalid('End time cannot be earlier than start time');
      setDraft(formatted);
      onCancel?.();
      return;
    }
    onCommit(parsed.epochMs);
  };

  return (
    <input
      ref={inputRef}
      type="text"
      autoFocus={autoFocus}
      value={editing ? draft : formatted}
      placeholder={placeholder}
      aria-label={role === 'start' ? 'Start time' : 'End time'}
      title="Click to edit time (e.g. 9:30 AM or 930)"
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
          onCancel?.();
          e.currentTarget.blur();
        }
      }}
      className="tabular-nums mx-auto block w-full max-w-[100px] rounded-lg border border-transparent bg-transparent px-1.5 py-1.5 text-center text-[14px] text-neutral-800 outline-none transition hover:bg-black/[0.04] focus:bg-white focus:ring-1 focus:ring-black/20 dark:text-neutral-200 dark:hover:bg-white/[0.05] dark:focus:bg-[#232329] dark:focus:ring-white/20"
    />
  );
}

interface NoteCellInputProps {
  value: string;
  inputRef?: (el: HTMLInputElement | null) => void;
  onChange: (next: string) => void;
}

function NoteCellInput({ value, inputRef, onChange }: NoteCellInputProps) {
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const [isOverflowing, setIsOverflowing] = useState(false);
  const [bubblePos, setBubblePos] = useState<{ top: number; left: number }>({ top: 0, left: 0 });
  const wrapperRef = useRef<HTMLDivElement>(null);
  const localInputRef = useRef<HTMLInputElement | null>(null);

  const showBubble = hovered && !focused && isOverflowing && value.trim().length > 0;

  useLayoutEffect(() => {
    if (!showBubble || !wrapperRef.current) return;
    const rect = wrapperRef.current.getBoundingClientRect();
    const centerX = rect.left + rect.width / 2;
    const left = Math.max(16, Math.min(centerX, window.innerWidth - 16));
    setBubblePos({
      top: rect.top - 10,
      left,
    });
  }, [showBubble, value]);

  return (
    <div
      ref={wrapperRef}
      onMouseEnter={() => {
        const el = localInputRef.current;
        setIsOverflowing(Boolean(el && el.scrollWidth > el.clientWidth + 1));
        setHovered(true);
      }}
      onMouseLeave={() => setHovered(false)}
      className="relative min-w-0"
    >
      <input
        ref={(el) => {
          localInputRef.current = el;
          inputRef?.(el);
        }}
        type="text"
        value={value}
        placeholder="Add note…"
        aria-label="Entry notes"
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault();
            e.currentTarget.blur();
          }
        }}
        className="w-full min-w-0 truncate rounded-lg border border-transparent bg-transparent px-2 py-1.5 text-[14px] text-neutral-700 placeholder-neutral-400 placeholder:text-center outline-none transition hover:bg-black/[0.04] focus:bg-white focus:ring-1 focus:ring-black/20 dark:text-neutral-300 dark:placeholder-neutral-600 dark:hover:bg-white/[0.05] dark:focus:bg-[#232329] dark:focus:ring-white/20"
      />

      {showBubble &&
        createPortal(
          <div
            role="tooltip"
            style={{ top: bubblePos.top, left: bubblePos.left }}
            className="pointer-events-none fixed z-50 max-w-sm -translate-x-1/2 -translate-y-full"
          >
            <div className="relative rounded-xl border border-black/[0.08] bg-white px-3.5 py-2.5 text-sm leading-snug text-neutral-800 shadow-xl dark:border-white/[0.1] dark:bg-[#242429] dark:text-neutral-100">
              <p className="whitespace-pre-wrap break-words">{value}</p>
              <span
                aria-hidden="true"
                className="absolute -bottom-1.5 left-1/2 h-3 w-3 -translate-x-1/2 rotate-45 border-b border-r border-black/[0.08] bg-white dark:border-white/[0.1] dark:bg-[#242429]"
              />
            </div>
          </div>,
          document.body,
        )}
    </div>
  );
}

function splitDayTitle(dateKey: string, todayKey: string): { primary: string; secondary: string } {
  const d = parseDateKey(dateKey);
  const yesterdayKey = addDaysToDateKey(todayKey, -1);
  const datePart = d.toLocaleDateString(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: d.getFullYear() !== new Date().getFullYear() ? 'numeric' : undefined,
  });
  if (dateKey === todayKey) return { primary: 'Today', secondary: datePart };
  if (dateKey === yesterdayKey) return { primary: 'Yesterday', secondary: datePart };
  return { primary: datePart, secondary: '' };
}

const PREVIOUS_DAYS_PER_PAGE = 14;

const LOG_GRID_COLS =
  'md:grid-cols-[minmax(110px,1fr)_minmax(150px,1.6fr)_86px_86px_70px_minmax(130px,1.6fr)_64px]';

export function TimeLogTable({
  scope = 'today',
  entries,
  projects,
  settings,
  nowMs,
  onUpdateEntry,
  onDeleteEntry,
  onDeleteZeroMinuteEntries,
  onReopenEntry,
  onStartNewFromEntry,
  onInsertManualEntry,
  onCreateFirstProject,
  onLoadSample,
  onOpenPreviousEntries,
  onShowToast,
}: TimeLogTableProps) {
  const cellRefs = useRef<Map<string, HTMLElement>>(new Map());
  const [editingRunningEndId, setEditingRunningEndId] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [visibleDays, setVisibleDays] = useState(PREVIOUS_DAYS_PER_PAGE);
  const [backfillDateKey, setBackfillDateKey] = useState('');
  // Keeps a day the user just added to on screen even if it is older than the visible page
  const [addedDateKey, setAddedDateKey] = useState<string | null>(null);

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
  const yesterdayKey = useMemo(() => addDaysToDateKey(todayKey, -1), [todayKey]);

  const scopedEntries = useMemo(
    () =>
      entries.filter((entry) =>
        scope === 'previous' ? entry.dateKey < todayKey : entry.dateKey >= todayKey,
      ),
    [entries, scope, todayKey],
  );
  const hasPreviousEntries = useMemo(
    () => entries.some((entry) => entry.dateKey < todayKey),
    [entries, todayKey],
  );

  const overlapMap = useMemo(() => findEntryOverlaps(scopedEntries), [scopedEntries]);

  const isSearching = scope === 'previous' && search.trim() !== '';
  const matchingEntries = useMemo(() => {
    if (!isSearching) return scopedEntries;
    const words = search.toLowerCase().split(/\s+/).filter(Boolean);
    return scopedEntries.filter((entry) => {
      const project = projectMap.get(entry.projectId);
      const code = project?.taskCodes.find((tc) => tc.id === entry.taskCodeId);
      const text = [
        project?.name ?? entry.projectNameSnapshot,
        code?.code ?? entry.taskCodeSnapshot,
        code?.label ?? entry.taskLabelSnapshot,
        entry.notes,
      ]
        .join(' ')
        .toLowerCase();
      return words.every((word) => text.includes(word));
    });
  }, [isSearching, search, scopedEntries, projectMap]);

  const groupedByDate = useMemo(() => {
    const map = new Map<string, TimeEntry[]>();
    for (const entry of matchingEntries) {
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
  }, [matchingEntries, projects, settings.roundingMode, overlapMap]);

  /**
   * Clicking Add Entry starts at the current clock time with blank Project & Task Code
   * so one-off or temporary items can be filled manually without modifying saved Projects.
   */
  const handleAddEntryOnDate = (dateKey: string) => {
    if (dateKey < todayKey) {
      setSearch('');
      setAddedDateKey(dateKey);
    }
    const now = new Date();
    let startMs: number;
    if (dateKey === todayKey) {
      startMs = now.getTime();
    } else {
      const d = parseDateKey(dateKey);
      d.setHours(now.getHours(), now.getMinutes(), 0, 0);
      startMs = d.getTime();
    }
    onInsertManualEntry({
      dateKey,
      projectId: '',
      taskCodeId: null,
      startTimeMs: startMs,
      endTimeMs: dateKey === todayKey ? null : startMs,
    });
    onShowToast(
      dateKey === todayKey ? 'Added new entry starting now' : 'Added entry for previous day',
      { undoable: true },
    );
  };

  if (scopedEntries.length === 0) {
    if (scope === 'previous') {
      return (
        <div className="flex max-w-[600px] flex-col items-start justify-center py-16">
          <h2 className="text-xl font-semibold tracking-tight text-neutral-900 dark:text-neutral-100">
            No previous entries
          </h2>
          <p className="mt-1.5 text-sm text-neutral-500 dark:text-neutral-400">
            Entries from yesterday and earlier days will appear here automatically.
          </p>
          <button
            type="button"
            onClick={() => handleAddEntryOnDate(yesterdayKey)}
            className="mt-5 inline-flex items-center gap-1.5 rounded-lg bg-black/[0.05] px-3.5 py-2 text-sm font-medium text-neutral-800 transition hover:bg-black/[0.09] dark:bg-white/[0.07] dark:text-neutral-100 dark:hover:bg-white/[0.12]"
          >
            <Plus className="h-4 w-4" />
            Add Entry for Yesterday
          </button>
        </div>
      );
    }

    return (
      <div className="flex max-w-[600px] flex-col items-start justify-center py-16">
        {activeProjects.length === 0 && entries.length === 0 ? (
          <>
            <h2 className="text-2xl font-semibold tracking-tight text-neutral-900 dark:text-neutral-100">
              Welcome to TimeFlow
            </h2>
            <p className="mt-2 text-[15px] leading-relaxed text-neutral-600 dark:text-neutral-400">
              Create your first project to begin tracking your workday. You can add task codes inside any project and review consolidated totals anytime.
            </p>
            <div className="mt-6 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={onCreateFirstProject}
                className="rounded-lg bg-neutral-900 px-4 py-2.5 text-sm font-medium text-white shadow-xs transition hover:bg-neutral-800 dark:bg-neutral-100 dark:text-neutral-900 dark:hover:bg-white"
              >
                Create Your First Project
              </button>
              <button
                type="button"
                onClick={onLoadSample}
                className="rounded-lg px-3.5 py-2.5 text-sm font-medium text-neutral-600 transition hover:bg-black/[0.05] hover:text-neutral-900 dark:text-neutral-400 dark:hover:bg-white/[0.06] dark:hover:text-neutral-100"
              >
                Explore Sample Data
              </button>
            </div>
          </>
        ) : (
          <>
            <h2 className="text-xl font-semibold tracking-tight text-neutral-900 dark:text-neutral-100">
              No time recorded today
            </h2>
            <p className="mt-1.5 text-sm text-neutral-500 dark:text-neutral-400">
              Click a project or task in the sidebar to start a live timer, or add a blank entry starting now.
            </p>
            <div className="mt-5 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => handleAddEntryOnDate(todayKey)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-black/[0.05] px-3.5 py-2 text-sm font-medium text-neutral-800 transition hover:bg-black/[0.09] dark:bg-white/[0.07] dark:text-neutral-100 dark:hover:bg-white/[0.12]"
              >
                <Plus className="h-4 w-4" />
                Add Entry
              </button>
              {hasPreviousEntries && onOpenPreviousEntries && (
                <button
                  type="button"
                  onClick={onOpenPreviousEntries}
                  className="rounded-lg px-3.5 py-2 text-sm font-medium text-neutral-600 transition hover:bg-black/[0.05] hover:text-neutral-900 dark:text-neutral-400 dark:hover:bg-white/[0.06] dark:hover:text-neutral-100"
                >
                  View Previous Entries
                </button>
              )}
            </div>
          </>
        )}
      </div>
    );
  }

  const shownDays =
    scope === 'previous'
      ? groupedByDate.filter((day, i) => i < visibleDays || day.dateKey === addedDateKey)
      : groupedByDate;

  return (
    <div className="w-full space-y-10">
      {scope === 'previous' && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <label className="flex min-w-[220px] flex-1 items-center gap-2 rounded-lg bg-black/[0.045] px-3 py-2 focus-within:ring-1 focus-within:ring-black/20 sm:max-w-sm dark:bg-white/[0.05] dark:focus-within:ring-white/20">
            <Search className="h-4 w-4 shrink-0 text-neutral-400" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search projects, codes, notes…"
              aria-label="Search previous entries"
              className="w-full bg-transparent text-sm text-neutral-800 placeholder-neutral-400 outline-none dark:text-neutral-200"
            />
          </label>
          <form
            className="flex items-center gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              handleAddEntryOnDate(backfillDateKey || yesterdayKey);
            }}
          >
            <input
              type="date"
              aria-label="Date for new entry"
              max={yesterdayKey}
              value={backfillDateKey || yesterdayKey}
              onChange={(e) => setBackfillDateKey(e.target.value)}
              className="tabular-nums rounded-lg bg-black/[0.045] px-2.5 py-2 text-xs font-medium text-neutral-800 outline-none focus:ring-1 focus:ring-black/20 dark:bg-white/[0.05] dark:text-neutral-200 dark:[color-scheme:dark] dark:focus:ring-white/20"
            />
            <button
              type="submit"
              className="inline-flex items-center gap-1 rounded-lg bg-black/[0.045] px-3 py-2 text-xs font-medium text-neutral-800 transition hover:bg-black/[0.08] dark:bg-white/[0.07] dark:text-neutral-200 dark:hover:bg-white/[0.12]"
            >
              <Plus className="h-3.5 w-3.5" />
              Add on Date
            </button>
          </form>
        </div>
      )}

      {isSearching && (
        <p role="status" className="text-sm text-neutral-500 dark:text-neutral-400">
          {matchingEntries.length === 0
            ? `No previous entries match “${search.trim()}”.`
            : `${matchingEntries.length} matching ${matchingEntries.length === 1 ? 'entry' : 'entries'}. Daily totals below count only matches.`}
        </p>
      )}

      {shownDays.map((day) => {
        const heading = splitDayTitle(day.dateKey, todayKey);
        return (
          <section key={day.dateKey}>
            {/* Clean Editorial Day Header */}
            <div className="flex flex-wrap items-baseline justify-between gap-3 border-b border-black/[0.08] pb-3.5 dark:border-white/[0.08]">
              <div className="flex flex-wrap items-baseline gap-3">
                <h2 className="text-2xl font-semibold tracking-tight text-neutral-900 dark:text-neutral-100">
                  {heading.primary}
                </h2>
                {heading.secondary && (
                  <span className="text-sm font-normal text-neutral-500 dark:text-neutral-400">
                    {heading.secondary}
                  </span>
                )}
                {day.overlapCount > 0 && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-rose-500/10 px-2.5 py-0.5 text-xs font-medium text-rose-700 dark:text-rose-300">
                    <AlertTriangle className="h-3 w-3" />
                    Overlap detected
                  </span>
                )}
                {day.zeroMinCount > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      onDeleteZeroMinuteEntries(day.dateKey);
                      onShowToast(
                        `Removed ${day.zeroMinCount} zero-minute ${day.zeroMinCount === 1 ? 'entry' : 'entries'}`,
                        { undoable: true },
                      );
                    }}
                    className="rounded-full bg-black/[0.05] px-2.5 py-0.5 text-xs font-medium text-neutral-600 transition hover:bg-black/[0.09] dark:bg-white/[0.07] dark:text-neutral-300 dark:hover:bg-white/[0.12]"
                  >
                    Clear 0m ({day.zeroMinCount})
                  </button>
                )}
              </div>

              <div className="flex items-center gap-4">
                <button
                  type="button"
                  onClick={() => handleAddEntryOnDate(day.dateKey)}
                  className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-medium text-neutral-600 transition hover:bg-black/[0.05] hover:text-neutral-900 dark:text-neutral-400 dark:hover:bg-white/[0.06] dark:hover:text-neutral-100"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add Entry
                </button>

                <div className="tabular-nums flex items-baseline gap-2.5">
                  <span className="text-sm text-neutral-500 dark:text-neutral-400">
                    {formatDurationExact(day.totalExactSeconds)}
                  </span>
                  <span className="text-lg font-semibold text-neutral-900 dark:text-white">
                    {day.totalHours.toFixed(1)}{' '}
                    <span className="text-xs font-normal text-neutral-400">hrs</span>
                  </span>
                </div>
              </div>
            </div>

            <div className="w-full">
              {/* Column Subheader */}
              <div
                className={`hidden grid-cols-1 items-center gap-2 border-b border-black/[0.05] px-2 py-2.5 text-xs font-medium text-neutral-500 md:grid ${LOG_GRID_COLS} dark:border-white/[0.05] dark:text-neutral-400`}
              >
                <span>Project</span>
                <span>Task Code</span>
                <span className="text-center">Start</span>
                <span className="text-center">End</span>
                <span className="text-right">Duration</span>
                <span className="text-center">Notes</span>
                <span className="sr-only">Actions</span>
              </div>

              {/* Entries */}
              <div className="divide-y divide-black/[0.045] dark:divide-white/[0.05]">
                  {day.entries.map((entry) => {
                    const project = entry.projectId ? projectMap.get(entry.projectId) : undefined;
                    const projectDisplayName =
                      project?.name ?? entry.projectNameSnapshot ?? 'Select project…';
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
                    const overlap = overlapMap.get(entry.id);

                    const rowProjectOptions: ComboboxOption[] = activeProjects.map((p) => ({
                      value: p.id,
                      label: p.name,
                    }));
                    if (!project && entry.projectId && entry.projectNameSnapshot) {
                      rowProjectOptions.unshift({
                        value: entry.projectId,
                        label: entry.projectNameSnapshot,
                      });
                    }

                    const genreMap = new Map(
                      (project?.genres ?? [])
                        .filter((g) => !g.archived)
                        .map((g) => [g.id, g.name]),
                    );
                    const rowTaskCodeOptions: ComboboxOption[] = projectCodes.map((tc) => {
                      const genreName = tc.genreId ? genreMap.get(tc.genreId) : undefined;
                      const sublabel = genreName
                        ? tc.label
                          ? `${genreName} · ${tc.label}`
                          : genreName
                        : tc.label || undefined;
                      return {
                        value: tc.id,
                        label: tc.code,
                        sublabel,
                      };
                    });

                    return (
                      <div
                        key={entry.id}
                        className={`group relative rounded-lg px-2 py-3 transition ${
                          overlap
                            ? 'bg-rose-500/[0.05]'
                            : isRunning
                              ? 'bg-emerald-500/[0.06] ring-1 ring-inset ring-emerald-500/20'
                              : 'hover:bg-black/[0.025] dark:hover:bg-white/[0.03]'
                        }`}
                      >
                        <div className={`grid grid-cols-1 items-center gap-2 ${LOG_GRID_COLS}`}>
                          {/* Editable Project (supports saved Projects OR temporary one-time entry) */}
                          <div className="min-w-0">
                            <SearchableCombobox
                              buttonRef={setCellRef(entry.id, 'project')}
                              ariaLabel="Project"
                              value={entry.projectId}
                              options={rowProjectOptions}
                              placeholder="Select project…"
                              displayValueOverride={
                                !project && entry.projectNameSnapshot
                                  ? entry.projectNameSnapshot
                                  : undefined
                              }
                              hideChevron
                              searchPlaceholder="Pick saved or type temporary…"
                              onChange={(nextPid) => {
                                if (nextPid === entry.projectId && !entry.projectNameSnapshot) {
                                  return;
                                }
                                const nextProj = projectMap.get(nextPid);
                                const firstTc =
                                  nextProj?.taskCodes.find((t) => !t.archived) ?? null;
                                onUpdateEntry(entry.id, {
                                  projectId: nextPid,
                                  taskCodeId: firstTc?.id ?? null,
                                });
                              }}
                              onUseCustomValue={(customName) => {
                                onUpdateEntry(entry.id, {
                                  projectId: '',
                                  projectNameSnapshot: customName,
                                  taskCodeId: null,
                                });
                              }}
                              onSelectedAdvance={() => focusCell(entry.id, 'taskCode')}
                              className="text-[14px] font-medium text-neutral-900 dark:text-neutral-100"
                            />
                          </div>

                          {/* Task Code (supports saved codes OR temporary one-time entry, never saved to Projects) */}
                          <div className="min-w-0">
                            <SearchableCombobox
                              buttonRef={setCellRef(entry.id, 'taskCode')}
                              ariaLabel="Task code"
                              value={entry.taskCodeId ?? ''}
                              options={rowTaskCodeOptions}
                              placeholder="Task code…"
                              displayValueOverride={
                                !entry.taskCodeId && entry.taskCodeSnapshot
                                  ? entry.taskCodeSnapshot
                                  : undefined
                              }
                              allowEmptyOption={{ value: '', label: 'No task code' }}
                              hideChevron
                              wrapSublabel
                              searchPlaceholder="Pick saved or type temporary…"
                              onChange={(val) => {
                                onUpdateEntry(entry.id, { taskCodeId: val || null });
                              }}
                              onUseCustomValue={(customCode) => {
                                onUpdateEntry(entry.id, {
                                  taskCodeId: null,
                                  taskCodeSnapshot: customCode,
                                  taskLabelSnapshot: '',
                                });
                              }}
                              onSelectedAdvance={() => focusCell(entry.id, 'start')}
                              className="text-[14px] text-neutral-700 dark:text-neutral-300"
                            />
                          </div>

                          {/* Start Time (centered) */}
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
                                  const syncedPrev = onUpdateEntry(entry.id, {
                                    startTimeMs: nextStartMs,
                                  });
                                  if (syncedPrev) {
                                    onShowToast(
                                      "Updated Start time and matched previous entry's End time",
                                      { undoable: true },
                                    );
                                  }
                                }
                              }}
                              onAdvance={() => focusCell(entry.id, isRunning ? 'notes' : 'end')}
                              onInvalid={(msg) => onShowToast(msg)}
                            />
                          </div>

                          {/* End Time (centered; click Running to type an End time manually if desired) */}
                          <div className="flex min-w-0 justify-center">
                            {isRunning && editingRunningEndId !== entry.id ? (
                              <button
                                type="button"
                                onClick={() => setEditingRunningEndId(entry.id)}
                                title="Click to enter an End time manually"
                                className="inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-xs font-medium text-emerald-700 transition hover:bg-emerald-500/10 dark:text-emerald-300"
                              >
                                <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-500" />
                                Running
                              </button>
                            ) : (
                              <TimeCellInput
                                inputRef={setCellRef(entry.id, 'end')}
                                autoFocus={editingRunningEndId === entry.id}
                                valueMs={entry.endTimeMs}
                                dateKey={entry.dateKey}
                                role="end"
                                referenceMs={entry.startTimeMs}
                                timeFormat={settings.timeFormat}
                                placeholder="End"
                                onCommit={(nextEndMs) => {
                                  setEditingRunningEndId(null);
                                  onUpdateEntry(entry.id, { endTimeMs: nextEndMs });
                                }}
                                onCancel={() => setEditingRunningEndId(null)}
                                onAdvance={() => focusCell(entry.id, 'notes')}
                                onClearEnd={() => onReopenEntry(entry.id)}
                                onInvalid={(msg) => onShowToast(msg)}
                              />
                            )}
                          </div>

                          {/* Duration: Clear Decimal Hours + Exact Time */}
                          <div className="tabular-nums text-right">
                            {isRunning ? (
                              <span className="text-[14px] font-medium text-emerald-700 dark:text-emerald-300">
                                {formatLiveClock(exactSecs)}
                              </span>
                            ) : (
                              <div>
                                <span className="text-[14px] font-semibold text-neutral-900 dark:text-neutral-100">
                                  {tenths.toFixed(1)}h
                                </span>
                                <span className="block text-[11px] text-neutral-400 dark:text-neutral-500">
                                  {formatDurationExact(exactSecs)}
                                </span>
                              </div>
                            )}
                          </div>

                          {/* Notes (hover bubble only if overflowing) */}
                          <NoteCellInput
                            inputRef={setCellRef(entry.id, 'notes')}
                            value={entry.notes}
                            onChange={(next) => onUpdateEntry(entry.id, { notes: next })}
                          />

                          {/* Accessible Start-New & Delete */}
                          <div className="flex shrink-0 items-center justify-end gap-0.5">
                            {!isRunning && (
                              <button
                                type="button"
                                onClick={() => onStartNewFromEntry(entry.id)}
                                title="End current timer and start a new entry for this project"
                                aria-label={`Start ${projectDisplayName} new`}
                                className="rounded-md p-1.5 text-neutral-400 transition hover:bg-black/[0.06] hover:text-neutral-900 focus:text-neutral-900 dark:text-neutral-500 dark:hover:bg-white/[0.08] dark:hover:text-white"
                              >
                                <Play className="h-3.5 w-3.5" />
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => {
                                onDeleteEntry(entry.id);
                                onShowToast('Entry deleted', { undoable: true });
                              }}
                              title="Delete entry"
                              aria-label={`Delete ${projectDisplayName} entry`}
                              className="rounded-md p-1.5 text-neutral-400 transition hover:bg-rose-500/10 hover:text-rose-600 focus:text-rose-600 dark:text-neutral-500 dark:hover:text-rose-400"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>

                        {/* Overlap Warning + 1-Click Fix */}
                        {overlap && (
                          <div className="mt-1.5 flex flex-wrap items-center gap-2 pl-2 text-xs text-rose-700 dark:text-rose-300">
                            <span className="inline-flex items-center gap-1 font-medium">
                              <AlertTriangle className="h-3.5 w-3.5" />
                              Overlaps another entry by {formatDurationExact(overlap.overlapSeconds)}
                            </span>
                            {overlap.snapStartToMs !== null && (
                              <button
                                type="button"
                                onClick={() => {
                                  onUpdateEntry(entry.id, { startTimeMs: overlap.snapStartToMs! });
                                  onShowToast('Adjusted Start time to resolve overlap', {
                                    undoable: true,
                                  });
                                }}
                                className="rounded-md bg-rose-500/15 px-2.5 py-0.5 font-medium text-rose-800 transition hover:bg-rose-500/25 dark:text-rose-200"
                              >
                                Set Start to{' '}
                                {formatTimeDisplay(overlap.snapStartToMs, settings.timeFormat)}
                              </button>
                            )}
                            {overlap.snapEndToMs !== null && (
                              <button
                                type="button"
                                onClick={() => {
                                  onUpdateEntry(entry.id, { endTimeMs: overlap.snapEndToMs! });
                                  onShowToast('Adjusted End time to resolve overlap', {
                                    undoable: true,
                                  });
                                }}
                                className="rounded-md bg-rose-500/15 px-2.5 py-0.5 font-medium text-rose-800 transition hover:bg-rose-500/25 dark:text-rose-200"
                              >
                                Set End to{' '}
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
          </section>
        );
      })}

      {groupedByDate.length > shownDays.length && (
        <button
          type="button"
          onClick={() => setVisibleDays((n) => n + PREVIOUS_DAYS_PER_PAGE)}
          className="mx-auto block rounded-lg bg-black/[0.045] px-4 py-2 text-sm font-medium text-neutral-700 transition hover:bg-black/[0.08] dark:bg-white/[0.07] dark:text-neutral-200 dark:hover:bg-white/[0.12]"
        >
          Show older days ({groupedByDate.length - shownDays.length} more)
        </button>
      )}
    </div>
  );
}

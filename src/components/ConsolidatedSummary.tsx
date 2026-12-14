import { Fragment, useEffect, useMemo, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Copy,
  X,
} from 'lucide-react';
import { consolidateEntries } from '../domain/consolidation';
import {
  addDaysToDateKey,
  formatDurationExact,
  formatTimeDisplay,
  getWeekBounds,
  parseDateKey,
  toDateKey,
} from '../domain/timeParser';
import { buildWeekMatrix } from '../domain/weekMatrix';
import type { AppSettings, Project, TimeEntry } from '../domain/types';
import { buildConsolidatedPlainText, buildWeekMatrixPlainText } from '../utils/export';

export type SummaryPeriod = 'today' | 'week' | 'day';
export type WeekViewMode = 'totals' | 'grid';

interface ConsolidatedSummaryProps {
  open: boolean;
  onClose: () => void;
  entries: TimeEntry[];
  projects: Project[];
  settings: AppSettings;
  nowMs: number;
  onHighlightProject: (projectId: string | null) => void;
  onHighlightEntry: (entryId: string | null) => void;
}

export function ConsolidatedSummary({
  open,
  onClose,
  entries,
  projects,
  settings,
  nowMs,
  onHighlightProject,
  onHighlightEntry,
}: ConsolidatedSummaryProps) {
  const todayKey = toDateKey(nowMs);
  const [period, setPeriod] = useState<SummaryPeriod>('today');
  const [weekMode, setWeekMode] = useState<WeekViewMode>('totals');
  const [anchorDateKey, setAnchorDateKey] = useState<string>(todayKey);
  const [projectsExpanded, setProjectsExpanded] = useState<boolean>(false);
  const [expandedProjectIds, setExpandedProjectIds] = useState<Set<string>>(new Set());
  const [expandedTaskKeys, setExpandedTaskKeys] = useState<Set<string>>(new Set());
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const range = useMemo(() => {
    if (period === 'today') {
      return {
        startKey: todayKey,
        endKey: todayKey,
        label: `Today (${parseDateKey(todayKey).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })})`,
      };
    }
    if (period === 'week') {
      const { startKey, endKey } = getWeekBounds(anchorDateKey, settings.weekStartsOn);
      const s = parseDateKey(startKey).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
      const e = parseDateKey(endKey).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
      return { startKey, endKey, label: `Week of ${s} – ${e}` };
    }
    return {
      startKey: anchorDateKey,
      endKey: anchorDateKey,
      label: parseDateKey(anchorDateKey).toLocaleDateString(undefined, {
        weekday: 'short',
        month: 'short',
        day: 'numeric',
      }),
    };
  }, [period, anchorDateKey, todayKey, settings.weekStartsOn]);

  const liveNowMs = settings.includeLiveTimerInSummary ? nowMs : null;

  const result = useMemo(
    () =>
      consolidateEntries({
        entries,
        projects,
        roundingMode: settings.roundingMode,
        startDateKey: range.startKey,
        endDateKey: range.endKey,
        includeLiveRunningNowMs: liveNowMs,
      }),
    [entries, projects, settings.roundingMode, range.startKey, range.endKey, liveNowMs],
  );

  const weekMatrix = useMemo(() => {
    if (period !== 'week' || weekMode !== 'grid') return null;
    return buildWeekMatrix({
      entries,
      projects,
      anchorDateKey,
      weekStartsOn: settings.weekStartsOn,
      roundingMode: settings.roundingMode,
      includeLiveRunningNowMs: liveNowMs,
    });
  }, [
    period,
    weekMode,
    entries,
    projects,
    anchorDateKey,
    settings.weekStartsOn,
    settings.roundingMode,
    liveNowMs,
  ]);

  if (!open) return null;

  const toggleProjectExpand = (projectId: string) => {
    setExpandedProjectIds((prev) => {
      const next = new Set(prev);
      if (next.has(projectId)) next.delete(projectId);
      else next.add(projectId);
      return next;
    });
  };

  const toggleTaskExpand = (key: string) => {
    setExpandedTaskKeys((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const handleCopySummary = async () => {
    const text =
      period === 'week' && weekMode === 'grid' && weekMatrix
        ? buildWeekMatrixPlainText(weekMatrix, range.label)
        : buildConsolidatedPlainText(result, range.label);
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Fallback
    }
  };

  return (
    <aside
      aria-label="Timesheet Summary Sidebar"
      className="flex h-full w-80 shrink-0 flex-col border-l border-black/[0.07] bg-[#f5f5f7] xl:w-[380px] dark:border-white/[0.07] dark:bg-[#131316]"
    >
      {/* Header */}
      <div className="border-b border-black/[0.06] px-5 py-4 dark:border-white/[0.07]">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-neutral-900 dark:text-neutral-100">
            Timesheet Summary
          </h2>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={handleCopySummary}
              disabled={result.projects.length === 0}
              className="inline-flex items-center gap-1 rounded-md bg-black/[0.045] px-2.5 py-1 text-xs font-medium text-neutral-700 transition hover:bg-black/[0.08] disabled:opacity-40 dark:bg-white/[0.06] dark:text-neutral-200 dark:hover:bg-white/[0.1]"
            >
              {copied ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-500" />
                  Copied
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" />
                  Copy
                </>
              )}
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close summary sidebar"
              className="rounded-lg p-1.5 text-neutral-400 hover:bg-black/[0.05] hover:text-neutral-700 dark:hover:bg-white/[0.06] dark:hover:text-neutral-200"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Period Tabs + Week Grid Toggle */}
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
          <div className="inline-flex rounded-lg bg-black/[0.05] p-0.5 dark:bg-white/[0.05]">
            {(
              [
                { id: 'today', label: 'Today' },
                { id: 'week', label: 'Week' },
                { id: 'day', label: 'Day' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setPeriod(tab.id);
                  if (tab.id === 'today') setAnchorDateKey(todayKey);
                }}
                className={`rounded-md px-3 py-1 text-xs font-medium transition ${
                  period === tab.id
                    ? 'bg-white text-neutral-900 shadow-xs dark:bg-[#242429] dark:text-white'
                    : 'text-neutral-500 hover:text-neutral-900 dark:text-neutral-400 dark:hover:text-neutral-200'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            {period === 'week' && (
              <div className="inline-flex rounded-lg bg-black/[0.05] p-0.5 dark:bg-white/[0.05]">
                {(
                  [
                    { id: 'totals', label: 'Totals' },
                    { id: 'grid', label: 'Week Grid' },
                  ] as const
                ).map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setWeekMode(m.id)}
                    className={`rounded-md px-2 py-1 text-[11px] font-medium transition ${
                      weekMode === m.id
                        ? 'bg-white text-neutral-900 shadow-xs dark:bg-[#242429] dark:text-white'
                        : 'text-neutral-500 hover:text-neutral-900 dark:text-neutral-400 dark:hover:text-neutral-200'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            )}

            {period !== 'today' && (
              <div className="flex items-center gap-0.5">
                <button
                  type="button"
                  aria-label="Previous period"
                  onClick={() =>
                    setAnchorDateKey((k) => addDaysToDateKey(k, period === 'week' ? -7 : -1))
                  }
                  className="rounded-md p-1 text-neutral-500 hover:bg-black/[0.05] dark:text-neutral-400 dark:hover:bg-white/[0.06]"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  aria-label="Next period"
                  onClick={() =>
                    setAnchorDateKey((k) => addDaysToDateKey(k, period === 'week' ? 7 : 1))
                  }
                  className="rounded-md p-1 text-neutral-500 hover:bg-black/[0.05] dark:text-neutral-400 dark:hover:bg-white/[0.06]"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            )}
          </div>
        </div>

        <div className="mt-2.5 text-xs text-neutral-500 dark:text-neutral-400">{range.label}</div>
      </div>

      {/* Body */}
      <div className="flex-1 overflow-y-auto">
        {period === 'week' && weekMode === 'grid' && weekMatrix ? (
          <div className="overflow-x-auto">
            {weekMatrix.projects.length === 0 ? (
              <div className="px-5 py-12 text-center text-xs text-neutral-400 dark:text-neutral-500">
                No logged entries for this week.
              </div>
            ) : (
              <table className="w-full border-collapse text-xs">
                <thead>
                  <tr className="border-b border-black/[0.06] text-[11px] font-medium text-neutral-500 dark:border-white/[0.06] dark:text-neutral-400">
                    <th className="px-4 py-2.5 text-left font-medium">Project / Code</th>
                    {weekMatrix.days.map((d) => (
                      <th key={d.dateKey} className="px-1.5 py-2.5 text-right font-medium">
                        <div>{d.shortDay}</div>
                        <div className="text-[10px] font-normal text-neutral-400">
                          {d.shortDate}
                        </div>
                      </th>
                    ))}
                    <th className="px-4 py-2.5 text-right font-semibold text-neutral-700 dark:text-neutral-200">
                      Total
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-black/[0.05] dark:divide-white/[0.05]">
                  {weekMatrix.projects.map((proj) => (
                    <Fragment key={proj.projectId}>
                      <tr
                        onMouseEnter={() => onHighlightProject(proj.projectId)}
                        onMouseLeave={() => onHighlightProject(null)}
                        className="transition hover:bg-black/[0.025] dark:hover:bg-white/[0.03]"
                      >
                        <td className="px-4 py-2.5 font-semibold text-neutral-900 dark:text-neutral-100">
                          <span className="block max-w-[115px] truncate">{proj.projectName}</span>
                        </td>
                        {weekMatrix.days.map((d) => {
                          const hrs = proj.byDateKey[d.dateKey]?.displayHours ?? 0;
                          return (
                            <td
                              key={d.dateKey}
                              className={`tabular-nums px-1.5 py-2.5 text-right ${
                                hrs > 0
                                  ? 'font-semibold text-neutral-900 dark:text-neutral-100'
                                  : 'text-neutral-300 dark:text-neutral-700'
                              }`}
                            >
                              {hrs > 0 ? hrs.toFixed(1) : '—'}
                            </td>
                          );
                        })}
                        <td className="tabular-nums px-4 py-2.5 text-right font-bold text-neutral-900 dark:text-white">
                          {proj.weekHours.toFixed(1)}
                        </td>
                      </tr>
                      {proj.taskCodes.map((tc) => (
                        <tr
                          key={`${proj.projectId}::${tc.taskCodeId ?? 'none'}`}
                          className="text-[11px] text-neutral-600 dark:text-neutral-400"
                        >
                          <td className="py-1.5 pl-6 pr-2">
                            <span className="block max-w-[100px] truncate" title={tc.label}>
                              {tc.code}
                            </span>
                          </td>
                          {weekMatrix.days.map((d) => {
                            const hrs = tc.byDateKey[d.dateKey]?.displayHours ?? 0;
                            return (
                              <td
                                key={d.dateKey}
                                className={`tabular-nums px-1.5 py-1.5 text-right ${
                                  hrs > 0
                                    ? 'text-neutral-700 dark:text-neutral-300'
                                    : 'text-neutral-300 dark:text-neutral-700'
                                }`}
                              >
                                {hrs > 0 ? hrs.toFixed(1) : '—'}
                              </td>
                            );
                          })}
                          <td className="tabular-nums px-4 py-1.5 text-right font-medium text-neutral-700 dark:text-neutral-300">
                            {tc.weekHours.toFixed(1)}
                          </td>
                        </tr>
                      ))}
                    </Fragment>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="border-t border-black/[0.08] font-semibold text-neutral-900 dark:border-white/[0.08] dark:text-white">
                    <td className="px-4 py-2.5">Total</td>
                    {weekMatrix.days.map((d) => {
                      const hrs = weekMatrix.dayTotals[d.dateKey]?.displayHours ?? 0;
                      return (
                        <td key={d.dateKey} className="tabular-nums px-1.5 py-2.5 text-right">
                          {hrs > 0 ? hrs.toFixed(1) : '0.0'}
                        </td>
                      );
                    })}
                    <td className="tabular-nums px-4 py-2.5 text-right text-sm font-bold">
                      {weekMatrix.grandTotalHours.toFixed(1)}
                    </td>
                  </tr>
                </tfoot>
              </table>
            )}
          </div>
        ) : result.projects.length === 0 ? (
          <div className="px-5 py-12 text-center text-xs text-neutral-400 dark:text-neutral-500">
            No logged entries for this period.
          </div>
        ) : (
          <div className="p-4">
            {/* Top-Level Expandable Total Card */}
            <button
              type="button"
              onClick={() => setProjectsExpanded((e) => !e)}
              aria-expanded={projectsExpanded}
              className="flex w-full items-center justify-between rounded-xl bg-white px-4 py-3.5 text-left shadow-xs ring-1 ring-black/[0.06] transition hover:bg-neutral-50 dark:bg-[#1b1b20] dark:ring-white/[0.07] dark:hover:bg-[#212127]"
            >
              <div className="flex items-center gap-2.5">
                <ChevronDown
                  className={`h-4 w-4 text-neutral-400 transition-transform ${
                    projectsExpanded ? 'rotate-0' : '-rotate-90'
                  }`}
                />
                <div>
                  <div className="text-sm font-semibold text-neutral-900 dark:text-white">
                    Total ({result.projects.length}{' '}
                    {result.projects.length === 1 ? 'project' : 'projects'})
                  </div>
                  <div className="text-xs text-neutral-500 dark:text-neutral-400">
                    {projectsExpanded ? 'Click a project for codes' : 'Click to show projects'}
                  </div>
                </div>
              </div>
              <div className="tabular-nums text-right">
                <div className="text-xl font-bold text-neutral-900 dark:text-white">
                  {result.totalDisplayHours.toFixed(1)} hrs
                </div>
                <div className="text-xs text-neutral-500 dark:text-neutral-400">
                  {formatDurationExact(result.totalExactSeconds)}
                </div>
              </div>
            </button>

            {/* Expanded Consolidated Projects */}
            {projectsExpanded && (
              <div className="mt-3 divide-y divide-black/[0.05] rounded-xl bg-white ring-1 ring-black/[0.06] dark:divide-white/[0.06] dark:bg-[#1b1b20] dark:ring-white/[0.07]">
                {result.projects.map((proj) => {
                  const isProjectOpen = expandedProjectIds.has(proj.projectId);
                  return (
                    <div
                      key={proj.projectId}
                      onMouseEnter={() => onHighlightProject(proj.projectId)}
                      onMouseLeave={() => onHighlightProject(null)}
                      className="px-4 py-3"
                    >
                      <button
                        type="button"
                        onClick={() => toggleProjectExpand(proj.projectId)}
                        className="flex w-full items-center justify-between gap-3 text-left"
                      >
                        <div className="flex min-w-0 items-center gap-2">
                          <ChevronDown
                            className={`h-3.5 w-3.5 shrink-0 text-neutral-400 transition-transform ${
                              isProjectOpen ? 'rotate-0' : '-rotate-90'
                            }`}
                          />
                          {proj.hasRunning && (
                            <span className="h-2 w-2 shrink-0 animate-pulse rounded-full bg-emerald-500" />
                          )}
                          <span className="truncate text-sm font-medium text-neutral-900 dark:text-neutral-100">
                            {proj.projectName}
                          </span>
                        </div>
                        <div className="tabular-nums shrink-0 text-right">
                          <span className="text-sm font-semibold text-neutral-900 dark:text-white">
                            {proj.displayHours.toFixed(1)} hrs
                          </span>
                        </div>
                      </button>

                      {isProjectOpen && proj.taskCodes.length > 0 && (
                        <div className="mt-2 space-y-1 border-l border-black/[0.08] pl-3 dark:border-white/[0.08]">
                          {proj.taskCodes.map((tc) => {
                            const tKey = `${proj.projectId}::${tc.taskCodeId ?? 'none'}`;
                            const isTaskOpen = expandedTaskKeys.has(tKey);
                            return (
                              <div key={tKey}>
                                <button
                                  type="button"
                                  onClick={() => toggleTaskExpand(tKey)}
                                  className="flex w-full items-center justify-between gap-2 rounded py-1 text-left text-xs transition hover:text-neutral-950 dark:hover:text-white"
                                >
                                  <span className="flex min-w-0 items-center gap-1.5 text-neutral-700 dark:text-neutral-300">
                                    <ChevronDown
                                      className={`h-3 w-3 shrink-0 text-neutral-400 transition-transform ${
                                        isTaskOpen ? 'rotate-0' : '-rotate-90'
                                      }`}
                                    />
                                    <span className="font-medium">{tc.code}</span>
                                    {tc.label && (
                                      <span className="truncate text-neutral-400 dark:text-neutral-500">
                                        — {tc.label}
                                      </span>
                                    )}
                                  </span>
                                  <span className="tabular-nums shrink-0 font-medium text-neutral-800 dark:text-neutral-200">
                                    {tc.displayHours.toFixed(1)} hrs
                                  </span>
                                </button>

                                {isTaskOpen && (
                                  <div className="mt-0.5 space-y-0.5 pl-4 pb-1">
                                    {tc.entries.map((e) => (
                                      <div
                                        key={e.id}
                                        onMouseEnter={() => onHighlightEntry(e.id)}
                                        onMouseLeave={() => onHighlightEntry(null)}
                                        className="tabular-nums flex items-center justify-between text-[11px] text-neutral-400 hover:text-neutral-700 dark:text-neutral-500 dark:hover:text-neutral-200"
                                      >
                                        <span>
                                          {period === 'week' ? `${e.dateKey.slice(5)} · ` : ''}
                                          {formatTimeDisplay(
                                            e.startTimeMs,
                                            settings.timeFormat,
                                          )}{' '}
                                          –{' '}
                                          {e.endTimeMs
                                            ? formatTimeDisplay(
                                                e.endTimeMs,
                                                settings.timeFormat,
                                              )
                                            : 'Running'}
                                        </span>
                                      </div>
                                    ))}
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>
    </aside>
  );
}

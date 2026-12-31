import { Fragment, useMemo, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Copy,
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
  entries: TimeEntry[];
  projects: Project[];
  settings: AppSettings;
  nowMs: number;
  onShowToast: (msg: string) => void;
}

export function ConsolidatedSummary({
  entries,
  projects,
  settings,
  nowMs,
  onShowToast,
}: ConsolidatedSummaryProps) {
  const todayKey = toDateKey(nowMs);
  const [period, setPeriod] = useState<SummaryPeriod>('today');
  const [weekMode, setWeekMode] = useState<WeekViewMode>('totals');
  const [anchorDateKey, setAnchorDateKey] = useState<string>(todayKey);
  const [collapsedProjectIds, setCollapsedProjectIds] = useState<Set<string>>(new Set());
  const [expandedTaskKeys, setExpandedTaskKeys] = useState<Set<string>>(new Set());
  const [copied, setCopied] = useState(false);

  const range = useMemo(() => {
    if (period === 'today') {
      return {
        startKey: todayKey,
        endKey: todayKey,
        label: `Today — ${parseDateKey(todayKey).toLocaleDateString(undefined, {
          weekday: 'long',
          month: 'short',
          day: 'numeric',
        })}`,
      };
    }
    if (period === 'week') {
      const { startKey, endKey } = getWeekBounds(anchorDateKey, settings.weekStartsOn);
      const s = parseDateKey(startKey).toLocaleDateString(undefined, {
        month: 'short',
        day: 'numeric',
      });
      const e = parseDateKey(endKey).toLocaleDateString(undefined, {
        month: 'short',
        day: 'numeric',
      });
      return { startKey, endKey, label: `Week of ${s} – ${e}` };
    }
    return {
      startKey: anchorDateKey,
      endKey: anchorDateKey,
      label: parseDateKey(anchorDateKey).toLocaleDateString(undefined, {
        weekday: 'long',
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

  // Separate completed-only total so users clearly see completed vs active running time
  const completedOnly = useMemo(
    () =>
      consolidateEntries({
        entries,
        projects,
        roundingMode: settings.roundingMode,
        startDateKey: range.startKey,
        endDateKey: range.endKey,
        includeLiveRunningNowMs: null,
      }),
    [entries, projects, settings.roundingMode, range.startKey, range.endKey],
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

  const toggleProjectExpand = (projectId: string) => {
    setCollapsedProjectIds((prev) => {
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
      onShowToast('Timesheet copied to clipboard');
      setTimeout(() => setCopied(false), 1800);
    } catch {
      onShowToast('Could not copy automatically');
    }
  };

  const liveDeltaSeconds = Math.max(0, result.totalExactSeconds - completedOnly.totalExactSeconds);

  return (
    <div className="w-full space-y-8">
      {/* Period Controls & Copy Action */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="inline-flex rounded-lg bg-black/[0.05] p-1 dark:bg-white/[0.06]">
            {(
              [
                { id: 'today', label: 'Today' },
                { id: 'week', label: 'This Week' },
                { id: 'day', label: 'Pick a Day' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setPeriod(tab.id);
                  if (tab.id === 'today') setAnchorDateKey(todayKey);
                }}
                className={`rounded-md px-3.5 py-1.5 text-sm font-medium transition ${
                  period === tab.id
                    ? 'bg-white text-neutral-900 shadow-xs dark:bg-[#242429] dark:text-white'
                    : 'text-neutral-600 hover:text-neutral-900 dark:text-neutral-400 dark:hover:text-neutral-100'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {period === 'week' && (
            <div className="inline-flex rounded-lg bg-black/[0.05] p-1 dark:bg-white/[0.06]">
              {(
                [
                  { id: 'totals', label: 'Project Breakdown' },
                  { id: 'grid', label: 'Daily Grid' },
                ] as const
              ).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setWeekMode(m.id)}
                  className={`rounded-md px-3 py-1.5 text-xs font-medium transition ${
                    weekMode === m.id
                      ? 'bg-white text-neutral-900 shadow-xs dark:bg-[#242429] dark:text-white'
                      : 'text-neutral-600 hover:text-neutral-900 dark:text-neutral-400 dark:hover:text-neutral-100'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
          )}

          {period !== 'today' && (
            <div className="flex items-center gap-1">
              <button
                type="button"
                aria-label="Previous period"
                onClick={() =>
                  setAnchorDateKey((k) => addDaysToDateKey(k, period === 'week' ? -7 : -1))
                }
                className="rounded-lg p-2 text-neutral-500 transition hover:bg-black/[0.05] hover:text-neutral-900 dark:text-neutral-400 dark:hover:bg-white/[0.06] dark:hover:text-white"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <input
                type="date"
                aria-label={period === 'week' ? 'Go to week containing' : 'Go to day'}
                value={anchorDateKey}
                onChange={(e) => {
                  if (e.target.value) setAnchorDateKey(e.target.value);
                }}
                className="tabular-nums rounded-lg bg-black/[0.05] px-2.5 py-1.5 text-xs font-medium text-neutral-800 outline-none focus:ring-1 focus:ring-black/20 dark:bg-white/[0.06] dark:text-neutral-200 dark:[color-scheme:dark] dark:focus:ring-white/20"
              />
              <button
                type="button"
                onClick={() => setAnchorDateKey(todayKey)}
                className="rounded-lg px-2.5 py-1 text-xs font-medium text-neutral-600 transition hover:bg-black/[0.05] hover:text-neutral-900 dark:text-neutral-400 dark:hover:bg-white/[0.06] dark:hover:text-white"
              >
                Current
              </button>
              <button
                type="button"
                aria-label="Next period"
                onClick={() =>
                  setAnchorDateKey((k) => addDaysToDateKey(k, period === 'week' ? 7 : 1))
                }
                className="rounded-lg p-2 text-neutral-500 transition hover:bg-black/[0.05] hover:text-neutral-900 dark:text-neutral-400 dark:hover:bg-white/[0.06] dark:hover:text-white"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={handleCopySummary}
          disabled={result.projects.length === 0}
          className="inline-flex items-center gap-2 rounded-lg bg-neutral-900 px-4 py-2 text-sm font-medium text-white shadow-xs transition hover:bg-neutral-800 disabled:opacity-40 dark:bg-neutral-100 dark:text-neutral-900 dark:hover:bg-white"
        >
          {copied ? (
            <>
              <Check className="h-4 w-4 text-emerald-400 dark:text-emerald-600" />
              Copied
            </>
          ) : (
            <>
              <Copy className="h-4 w-4" />
              Copy Timesheet
            </>
          )}
        </button>
      </div>

      {/* Prominent Total Recorded Header */}
      <div className="flex flex-wrap items-baseline justify-between gap-4 border-b border-black/[0.08] pb-5 dark:border-white/[0.08]">
        <div>
          <h2 className="text-xl font-semibold tracking-tight text-neutral-900 dark:text-neutral-100">
            {range.label}
          </h2>
          <p className="mt-1 text-sm text-neutral-500 dark:text-neutral-400">
            {result.projects.length === 0
              ? 'No recorded entries for this period.'
              : `${result.projects.length} ${result.projects.length === 1 ? 'project' : 'projects'} · ${result.totalEntryCount} ${result.totalEntryCount === 1 ? 'entry' : 'entries'}`}
            {result.hasRunning && settings.includeLiveTimerInSummary && liveDeltaSeconds > 0 && (
              <span className="ml-2 font-medium text-emerald-700 dark:text-emerald-300">
                (includes {formatDurationExact(liveDeltaSeconds)} live)
              </span>
            )}
            {result.hasRunning && !settings.includeLiveTimerInSummary && (
              <span className="ml-2 text-neutral-400 dark:text-neutral-500">
                (completed time only; active timer excluded)
              </span>
            )}
          </p>
        </div>

        <div className="tabular-nums text-right">
          <div className="text-3xl font-semibold tracking-tight text-neutral-900 dark:text-white">
            {result.totalDisplayHours.toFixed(1)}{' '}
            <span className="text-base font-normal text-neutral-400">hrs</span>
          </div>
          <div className="text-sm text-neutral-500 dark:text-neutral-400">
            {formatDurationExact(result.totalExactSeconds)} total
          </div>
        </div>
      </div>

      {/* Body: Daily Grid OR Project/Task Breakdown */}
      {result.projects.length === 0 ? null : period === 'week' &&
        weekMode === 'grid' &&
        weekMatrix ? (
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-sm">
            <thead>
              <tr className="border-b border-black/[0.08] text-xs font-medium text-neutral-500 dark:border-white/[0.08] dark:text-neutral-400">
                <th className="py-3 pr-4 text-left font-medium">Project / Task Code</th>
                {weekMatrix.days.map((d) => (
                  <th key={d.dateKey} className="px-3 py-3 text-right font-medium">
                    <div>{d.shortDay}</div>
                    <div className="text-[11px] font-normal text-neutral-400">{d.shortDate}</div>
                  </th>
                ))}
                <th className="py-3 pl-4 text-right font-semibold text-neutral-800 dark:text-neutral-200">
                  Total
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-black/[0.05] dark:divide-white/[0.06]">
              {weekMatrix.projects.map((proj) => (
                <Fragment key={proj.projectId}>
                  <tr className="transition hover:bg-black/[0.02] dark:hover:bg-white/[0.025]">
                    <td className="py-3.5 pr-4 font-semibold text-neutral-900 dark:text-neutral-100">
                      {proj.projectName}
                    </td>
                    {weekMatrix.days.map((d) => {
                      const hrs = proj.byDateKey[d.dateKey]?.displayHours ?? 0;
                      return (
                        <td
                          key={d.dateKey}
                          className={`tabular-nums px-3 py-3.5 text-right ${
                            hrs > 0
                              ? 'font-semibold text-neutral-900 dark:text-neutral-100'
                              : 'text-neutral-300 dark:text-neutral-700'
                          }`}
                        >
                          {hrs > 0 ? hrs.toFixed(1) : '—'}
                        </td>
                      );
                    })}
                    <td className="tabular-nums py-3.5 pl-4 text-right font-bold text-neutral-900 dark:text-white">
                      {proj.weekHours.toFixed(1)}
                    </td>
                  </tr>
                  {proj.taskCodes.map((tc) => (
                    <tr
                      key={`${proj.projectId}::${tc.taskCodeId ?? 'none'}`}
                      className="text-[13px] text-neutral-600 dark:text-neutral-400"
                    >
                      <td className="py-2 pl-5 pr-4">
                        <span className="font-medium text-neutral-700 dark:text-neutral-300">
                          {tc.code}
                        </span>
                        {tc.label && (
                          <span className="ml-2 text-neutral-400 dark:text-neutral-500">
                            {tc.label}
                          </span>
                        )}
                      </td>
                      {weekMatrix.days.map((d) => {
                        const hrs = tc.byDateKey[d.dateKey]?.displayHours ?? 0;
                        return (
                          <td
                            key={d.dateKey}
                            className={`tabular-nums px-3 py-2 text-right ${
                              hrs > 0
                                ? 'text-neutral-700 dark:text-neutral-300'
                                : 'text-neutral-300 dark:text-neutral-700'
                            }`}
                          >
                            {hrs > 0 ? hrs.toFixed(1) : '—'}
                          </td>
                        );
                      })}
                      <td className="tabular-nums py-2 pl-4 text-right font-medium text-neutral-700 dark:text-neutral-300">
                        {tc.weekHours.toFixed(1)}
                      </td>
                    </tr>
                  ))}
                </Fragment>
              ))}
            </tbody>
            <tfoot>
              <tr className="border-t border-black/[0.1] font-semibold text-neutral-900 dark:border-white/[0.1] dark:text-white">
                <td className="py-3.5 pr-4">Daily Total</td>
                {weekMatrix.days.map((d) => {
                  const hrs = weekMatrix.dayTotals[d.dateKey]?.displayHours ?? 0;
                  return (
                    <td key={d.dateKey} className="tabular-nums px-3 py-3.5 text-right">
                      {hrs > 0 ? hrs.toFixed(1) : '0.0'}
                    </td>
                  );
                })}
                <td className="tabular-nums py-3.5 pl-4 text-right text-base font-bold">
                  {weekMatrix.grandTotalHours.toFixed(1)}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      ) : (
        <div className="divide-y divide-black/[0.06] dark:divide-white/[0.07]">
          {result.projects.map((proj) => {
            const isProjectOpen = !collapsedProjectIds.has(proj.projectId);
            return (
              <div key={proj.projectId} className="py-4">
                <button
                  type="button"
                  onClick={() => toggleProjectExpand(proj.projectId)}
                  aria-expanded={isProjectOpen}
                  className="flex w-full items-center justify-between gap-4 text-left transition hover:opacity-85"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <ChevronDown
                      className={`h-4 w-4 shrink-0 text-neutral-400 transition-transform ${
                        isProjectOpen ? 'rotate-0' : '-rotate-90'
                      }`}
                    />
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="truncate text-base font-semibold text-neutral-900 dark:text-neutral-100">
                          {proj.projectName}
                        </span>
                        {proj.hasRunning && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[11px] font-medium text-emerald-700 dark:text-emerald-300">
                            <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-500" />
                            Active
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-neutral-500 dark:text-neutral-400">
                        {proj.entryCount} {proj.entryCount === 1 ? 'entry' : 'entries'} ·{' '}
                        {formatDurationExact(proj.exactSeconds)}
                      </div>
                    </div>
                  </div>

                  <div className="tabular-nums shrink-0 text-right text-lg font-semibold text-neutral-900 dark:text-white">
                    {proj.displayHours.toFixed(1)}{' '}
                    <span className="text-xs font-normal text-neutral-400">hrs</span>
                  </div>
                </button>

                {/* Task Code Breakdown (always clean and readable when project expanded) */}
                {isProjectOpen && proj.taskCodes.length > 0 && (
                  <div className="mt-3 space-y-2 border-l border-black/[0.08] pl-7 dark:border-white/[0.08]">
                    {proj.taskCodes.map((tc) => {
                      const tKey = `${proj.projectId}::${tc.taskCodeId ?? 'none'}`;
                      const isTaskOpen = expandedTaskKeys.has(tKey);
                      return (
                        <div key={tKey}>
                          <button
                            type="button"
                            onClick={() => toggleTaskExpand(tKey)}
                            className="flex w-full items-center justify-between gap-3 rounded-md py-1.5 text-left text-sm transition hover:text-neutral-950 dark:hover:text-white"
                          >
                            <span className="flex min-w-0 items-center gap-2 text-neutral-700 dark:text-neutral-300">
                              <ChevronDown
                                className={`h-3.5 w-3.5 shrink-0 text-neutral-400 transition-transform ${
                                  isTaskOpen ? 'rotate-0' : '-rotate-90'
                                }`}
                              />
                              <span className="font-medium text-neutral-900 dark:text-neutral-100">
                                {tc.code}
                              </span>
                              {tc.label && (
                                <span className="whitespace-normal break-words text-neutral-500 dark:text-neutral-400">
                                  — {tc.label}
                                </span>
                              )}
                            </span>
                            <span className="tabular-nums shrink-0 text-sm font-medium text-neutral-800 dark:text-neutral-200">
                              {tc.displayHours.toFixed(1)} hrs{' '}
                              <span className="ml-1 text-xs font-normal text-neutral-400">
                                ({formatDurationExact(tc.exactSeconds)})
                              </span>
                            </span>
                          </button>

                          {isTaskOpen && (
                            <div className="mt-1 space-y-1 pl-6 pb-1">
                              {tc.entries.map((e) => (
                                <div
                                  key={e.id}
                                  className="tabular-nums flex items-center justify-between text-xs text-neutral-500 dark:text-neutral-400"
                                >
                                  <span>
                                    {period === 'week' ? `${e.dateKey} · ` : ''}
                                    {formatTimeDisplay(e.startTimeMs, settings.timeFormat)} –{' '}
                                    {e.endTimeMs
                                      ? formatTimeDisplay(e.endTimeMs, settings.timeFormat)
                                      : 'Running'}
                                  </span>
                                  {e.notes && (
                                    <span className="ml-3 max-w-xs truncate italic">
                                      {e.notes}
                                    </span>
                                  )}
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
  );
}

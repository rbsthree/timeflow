import { useMemo, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Copy,
  Layers,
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
import type { AppSettings, Project, TimeEntry } from '../domain/types';
import { buildConsolidatedPlainText } from '../utils/export';

export type SummaryPeriod = 'today' | 'week' | 'day';

interface ConsolidatedSummaryProps {
  entries: TimeEntry[];
  projects: Project[];
  settings: AppSettings;
  nowMs: number;
  onHighlightProject: (projectId: string | null) => void;
  onHighlightEntry: (entryId: string | null) => void;
}

export function ConsolidatedSummary({
  entries,
  projects,
  settings,
  nowMs,
  onHighlightProject,
  onHighlightEntry,
}: ConsolidatedSummaryProps) {
  const todayKey = toDateKey(nowMs);
  const [period, setPeriod] = useState<SummaryPeriod>('today');
  const [anchorDateKey, setAnchorDateKey] = useState<string>(todayKey);
  const [includeLive, setIncludeLive] = useState<boolean>(true);
  const [expandedProjectIds, setExpandedProjectIds] = useState<Set<string>>(new Set());
  const [expandedTaskKeys, setExpandedTaskKeys] = useState<Set<string>>(new Set());
  const [copied, setCopied] = useState(false);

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

  const result = useMemo(
    () =>
      consolidateEntries({
        entries,
        projects,
        roundingMode: settings.roundingMode,
        startDateKey: range.startKey,
        endDateKey: range.endKey,
        includeLiveRunningNowMs: includeLive ? nowMs : null,
      }),
    [entries, projects, settings.roundingMode, range.startKey, range.endKey, includeLive, nowMs],
  );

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
    const text = buildConsolidatedPlainText(result, range.label);
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Fallback
    }
  };

  return (
    <aside className="rounded-xl border border-neutral-200 bg-white shadow-xs lg:sticky lg:top-4 dark:border-neutral-800 dark:bg-neutral-900">
      {/* Header */}
      <div className="border-b border-neutral-100 px-5 py-4 dark:border-neutral-800">
        <div className="flex items-start justify-between gap-2">
          <div>
            <div className="flex items-center gap-2">
              <Layers className="h-4 w-4 text-neutral-700 dark:text-neutral-300" />
              <h2 className="text-[15px] font-semibold text-neutral-900 dark:text-white">
                Timesheet Summary
              </h2>
            </div>
            <p className="mt-0.5 text-xs text-neutral-500 dark:text-neutral-400">
              Combines repeated blocks per project &amp; code for easy reading.
            </p>
          </div>
          <button
            type="button"
            onClick={handleCopySummary}
            disabled={result.projects.length === 0}
            className="inline-flex shrink-0 items-center gap-1 rounded-md border border-neutral-200 bg-neutral-50 px-2.5 py-1 text-xs font-medium text-neutral-700 transition hover:bg-neutral-100 disabled:opacity-40 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-200 dark:hover:bg-neutral-700"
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
        </div>

        {/* Period Tabs */}
        <div className="mt-3 flex items-center justify-between gap-2">
          <div className="inline-flex rounded-lg bg-neutral-100 p-0.5 dark:bg-neutral-800">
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
                    ? 'bg-white text-neutral-900 shadow-xs dark:bg-neutral-700 dark:text-white'
                    : 'text-neutral-500 hover:text-neutral-900 dark:text-neutral-400 dark:hover:text-neutral-200'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {period !== 'today' && (
            <div className="flex items-center gap-1">
              <button
                type="button"
                aria-label="Previous period"
                onClick={() =>
                  setAnchorDateKey((k) => addDaysToDateKey(k, period === 'week' ? -7 : -1))
                }
                className="rounded-md p-1 text-neutral-500 hover:bg-neutral-100 dark:text-neutral-400 dark:hover:bg-neutral-800"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <button
                type="button"
                aria-label="Next period"
                onClick={() =>
                  setAnchorDateKey((k) => addDaysToDateKey(k, period === 'week' ? 7 : 1))
                }
                className="rounded-md p-1 text-neutral-500 hover:bg-neutral-100 dark:text-neutral-400 dark:hover:bg-neutral-800"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          )}
        </div>

        <div className="mt-2.5 flex items-center justify-between text-xs text-neutral-500 dark:text-neutral-400">
          <span>{range.label}</span>
          {result.hasRunning && (
            <label className="inline-flex cursor-pointer items-center gap-1.5 select-none">
              <input
                type="checkbox"
                checked={includeLive}
                onChange={(e) => setIncludeLive(e.target.checked)}
                className="h-3.5 w-3.5 rounded border-neutral-300 text-emerald-600 focus:ring-emerald-500 dark:border-neutral-600"
              />
              <span className="font-medium text-emerald-600 dark:text-emerald-400">
                Include live timer
              </span>
            </label>
          )}
        </div>
      </div>

      {/* Consolidated Project List */}
      <div className="divide-y divide-neutral-100 dark:divide-neutral-800">
        {result.projects.length === 0 ? (
          <div className="px-5 py-10 text-center text-xs text-neutral-400 dark:text-neutral-500">
            No logged entries for this period.
          </div>
        ) : (
          result.projects.map((proj) => {
            const isExpanded = expandedProjectIds.has(proj.projectId);
            const showTasksInline = proj.taskCodes.length > 0;

            return (
              <div
                key={proj.projectId}
                onMouseEnter={() => onHighlightProject(proj.projectId)}
                onMouseLeave={() => onHighlightProject(null)}
                className="px-5 py-3.5 transition hover:bg-neutral-50 dark:hover:bg-neutral-800/40"
              >
                {/* Project Row */}
                <button
                  type="button"
                  onClick={() => toggleProjectExpand(proj.projectId)}
                  className="flex w-full items-start justify-between gap-3 text-left"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`h-2.5 w-2.5 shrink-0 rounded-full ${
                          proj.hasRunning ? 'animate-pulse' : ''
                        }`}
                        style={{ backgroundColor: proj.projectColor }}
                      />
                      <span className="truncate text-sm font-semibold text-neutral-900 dark:text-neutral-100">
                        {proj.projectName}
                      </span>
                      <span className="rounded bg-neutral-100 px-1.5 py-0.5 text-[11px] font-medium text-neutral-500 dark:bg-neutral-800 dark:text-neutral-400">
                        {proj.entryCount === 1 ? '1 block' : `${proj.entryCount} blocks merged`}
                      </span>
                    </div>
                  </div>

                  <div className="tabular-nums shrink-0 text-right">
                    <div className="text-base font-bold leading-tight text-neutral-900 dark:text-white">
                      {proj.displayHours.toFixed(1)}
                      <span className="ml-1 text-xs font-normal text-neutral-400">hrs</span>
                    </div>
                    <div className="text-[11px] text-neutral-400 dark:text-neutral-500">
                      {formatDurationExact(proj.exactSeconds)}
                    </div>
                  </div>
                </button>

                {/* Task Code Breakdown */}
                {showTasksInline && (
                  <div className="mt-2.5 space-y-1 border-l-2 border-neutral-200 pl-3 dark:border-neutral-700">
                    {proj.taskCodes.map((tc) => {
                      const tKey = `${proj.projectId}::${tc.taskCodeId ?? 'none'}`;
                      const isTaskExpanded = isExpanded || expandedTaskKeys.has(tKey);
                      return (
                        <div key={tKey}>
                          <button
                            type="button"
                            onClick={() => toggleTaskExpand(tKey)}
                            className="flex w-full items-center justify-between gap-2 rounded py-0.5 text-left text-[13px] transition hover:text-neutral-950 dark:hover:text-white"
                          >
                            <span className="flex min-w-0 items-center gap-1.5 text-neutral-700 dark:text-neutral-300">
                              <ChevronDown
                                className={`h-3.5 w-3.5 shrink-0 text-neutral-400 transition-transform ${
                                  isTaskExpanded ? 'rotate-0' : '-rotate-90'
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
                              {tc.displayHours.toFixed(1)}
                              <span className="ml-1 text-[11px] font-normal text-neutral-400">
                                ({formatDurationExact(tc.exactSeconds)})
                              </span>
                            </span>
                          </button>

                          {isTaskExpanded && (
                            <div className="mt-1 space-y-0.5 pl-5 pb-1">
                              {tc.entries.map((e) => (
                                <div
                                  key={e.id}
                                  onMouseEnter={() => onHighlightEntry(e.id)}
                                  onMouseLeave={() => onHighlightEntry(null)}
                                  className="tabular-nums flex items-center justify-between text-xs text-neutral-400 hover:text-neutral-700 dark:text-neutral-500 dark:hover:text-neutral-200"
                                >
                                  <span>
                                    {period === 'week' ? `${e.dateKey.slice(5)} · ` : ''}
                                    {formatTimeDisplay(e.startTimeMs, settings.timeFormat)} –{' '}
                                    {e.endTimeMs
                                      ? formatTimeDisplay(e.endTimeMs, settings.timeFormat)
                                      : 'Running'}
                                  </span>
                                  {e.notes && (
                                    <span className="ml-2 max-w-[140px] truncate italic">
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
          })
        )}
      </div>

      {/* Grand Total Footer */}
      {result.projects.length > 0 && (
        <div className="flex items-center justify-between rounded-b-xl border-t border-neutral-200 bg-neutral-50 px-5 py-3.5 dark:border-neutral-800 dark:bg-neutral-900">
          <div>
            <div className="text-[13px] font-semibold text-neutral-800 dark:text-neutral-200">
              Total ({result.projects.length}{' '}
              {result.projects.length === 1 ? 'project' : 'projects'})
            </div>
            <div className="text-[11px] text-neutral-400 dark:text-neutral-500">
              {settings.roundingMode === 'exact_sum_then_round'
                ? 'Summed from exact timestamps'
                : 'Summed from 0.1h segments'}
            </div>
          </div>
          <div className="tabular-nums text-right">
            <div className="text-xl font-bold text-neutral-900 dark:text-white">
              {result.totalDisplayHours.toFixed(1)} hrs
            </div>
            <div className="text-xs text-neutral-500 dark:text-neutral-400">
              {formatDurationExact(result.totalExactSeconds)} exact
            </div>
          </div>
        </div>
      )}
    </aside>
  );
}

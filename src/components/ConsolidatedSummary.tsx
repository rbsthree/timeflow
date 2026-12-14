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
  const [includeLive, setIncludeLive] = useState<boolean>(false);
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
    <aside className="flex h-full flex-col rounded-xl border border-slate-200/90 bg-white shadow-xs lg:sticky lg:top-4 lg:max-h-[calc(100vh-2rem)] dark:border-slate-800 dark:bg-slate-900">
      {/* Header */}
      <div className="border-b border-slate-100 px-5 py-3.5 dark:border-slate-800">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Layers className="h-4 w-4 text-indigo-500" />
            <h2 className="text-sm font-semibold text-slate-800 dark:text-slate-100">
              Consolidated Totals
            </h2>
          </div>
          <button
            type="button"
            onClick={handleCopySummary}
            disabled={result.projects.length === 0}
            className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] font-medium text-slate-600 transition hover:bg-slate-100 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
          >
            {copied ? (
              <>
                <Check className="h-3 w-3 text-emerald-500" />
                Copied
              </>
            ) : (
              <>
                <Copy className="h-3 w-3" />
                Copy
              </>
            )}
          </button>
        </div>

        {/* Period Tabs */}
        <div className="mt-2.5 flex items-center justify-between gap-2">
          <div className="inline-flex rounded-lg bg-slate-100 p-0.5 dark:bg-slate-800">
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
                className={`rounded-md px-2.5 py-1 text-xs font-medium transition ${
                  period === tab.id
                    ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-700 dark:text-white'
                    : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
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
                className="rounded-md p-1 text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                aria-label="Next period"
                onClick={() =>
                  setAnchorDateKey((k) => addDaysToDateKey(k, period === 'week' ? 7 : 1))
                }
                className="rounded-md p-1 text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
              >
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          )}
        </div>

        <div className="mt-2 flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
          <span>{range.label}</span>
          {result.hasRunning && (
            <label className="inline-flex cursor-pointer items-center gap-1.5 select-none">
              <input
                type="checkbox"
                checked={includeLive}
                onChange={(e) => setIncludeLive(e.target.checked)}
                className="h-3 w-3 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
              />
              <span className="text-emerald-600 dark:text-emerald-400">+ Live timer</span>
            </label>
          )}
        </div>
      </div>

      {/* Consolidated Project List */}
      <div className="flex-1 divide-y divide-slate-100 overflow-y-auto dark:divide-slate-800">
        {result.projects.length === 0 ? (
          <div className="flex h-full min-h-[240px] items-center justify-center px-4 py-12 text-center text-xs text-slate-400 dark:text-slate-500">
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
                className="px-5 py-3.5 transition hover:bg-slate-50/70 dark:hover:bg-slate-800/30"
              >
                {/* Project Row */}
                <button
                  type="button"
                  onClick={() => toggleProjectExpand(proj.projectId)}
                  className="flex w-full items-start justify-between gap-2 text-left"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span
                        className={`h-2.5 w-2.5 shrink-0 rounded-full ${
                          proj.hasRunning ? 'animate-pulse' : ''
                        }`}
                        style={{ backgroundColor: proj.projectColor }}
                      />
                      <span className="truncate text-sm font-semibold text-slate-800 dark:text-slate-100">
                        {proj.projectName}
                      </span>
                      <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-500 dark:bg-slate-800 dark:text-slate-400">
                        {proj.entryCount} {proj.entryCount === 1 ? 'block' : 'blocks'}
                      </span>
                    </div>
                  </div>

                  <div className="tabular-nums shrink-0 text-right">
                    <div className="text-base font-bold leading-tight text-slate-900 dark:text-white">
                      {proj.displayHours.toFixed(1)}
                      <span className="ml-0.5 text-xs font-normal text-slate-400">hrs</span>
                    </div>
                    <div className="text-[11px] text-slate-400 dark:text-slate-500">
                      {formatDurationExact(proj.exactSeconds)}
                    </div>
                  </div>
                </button>

                {/* Task Code Breakdown (Always neatly listed per project) */}
                {showTasksInline && (
                  <div className="mt-2 space-y-1 border-l-2 border-slate-100 pl-3 dark:border-slate-800">
                    {proj.taskCodes.map((tc) => {
                      const tKey = `${proj.projectId}::${tc.taskCodeId ?? 'none'}`;
                      const isTaskExpanded = isExpanded || expandedTaskKeys.has(tKey);
                      return (
                        <div key={tKey}>
                          <button
                            type="button"
                            onClick={() => toggleTaskExpand(tKey)}
                            className="flex w-full items-center justify-between gap-2 rounded py-0.5 text-left text-xs transition hover:text-indigo-600 dark:hover:text-indigo-400"
                          >
                            <span className="flex min-w-0 items-center gap-1.5 text-slate-600 dark:text-slate-300">
                              <ChevronDown
                                className={`h-3 w-3 shrink-0 text-slate-400 transition-transform ${
                                  isTaskExpanded ? 'rotate-0' : '-rotate-90'
                                }`}
                              />
                              <span className="font-medium">{tc.code}</span>
                              {tc.label && (
                                <span className="truncate text-slate-400 dark:text-slate-500">
                                  — {tc.label}
                                </span>
                              )}
                            </span>
                            <span className="tabular-nums shrink-0 font-medium text-slate-700 dark:text-slate-200">
                              {tc.displayHours.toFixed(1)}
                              <span className="ml-1 text-[10px] font-normal text-slate-400">
                                ({formatDurationExact(tc.exactSeconds)})
                              </span>
                            </span>
                          </button>

                          {isTaskExpanded && (
                            <div className="mt-1 space-y-0.5 pl-4 pb-1">
                              {tc.entries.map((e) => (
                                <div
                                  key={e.id}
                                  onMouseEnter={() => onHighlightEntry(e.id)}
                                  onMouseLeave={() => onHighlightEntry(null)}
                                  className="tabular-nums flex items-center justify-between text-[11px] text-slate-400 hover:text-slate-700 dark:text-slate-500 dark:hover:text-slate-200"
                                >
                                  <span>
                                    {period === 'week' ? `${e.dateKey.slice(5)} · ` : ''}
                                    {formatTimeDisplay(e.startTimeMs, settings.timeFormat)} –{' '}
                                    {e.endTimeMs
                                      ? formatTimeDisplay(e.endTimeMs, settings.timeFormat)
                                      : 'Running'}
                                  </span>
                                  {e.notes && (
                                    <span className="ml-2 max-w-[130px] truncate italic">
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
        <div className="mt-auto flex items-center justify-between rounded-b-xl border-t border-slate-200 bg-slate-50/80 px-5 py-3.5 dark:border-slate-800 dark:bg-slate-900/90">
          <div>
            <div className="text-xs font-semibold text-slate-700 dark:text-slate-200">
              Total ({result.projects.length}{' '}
              {result.projects.length === 1 ? 'project' : 'projects'})
            </div>
            <div className="text-[11px] text-slate-400 dark:text-slate-500">
              {settings.roundingMode === 'exact_sum_then_round'
                ? 'Summed from exact timestamps'
                : 'Summed from 0.1h segments'}
            </div>
          </div>
          <div className="tabular-nums text-right">
            <div className="text-lg font-bold text-indigo-600 dark:text-indigo-400">
              {result.totalDisplayHours.toFixed(1)} hrs
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400">
              {formatDurationExact(result.totalExactSeconds)} exact
            </div>
          </div>
        </div>
      )}
    </aside>
  );
}

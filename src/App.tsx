import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Clock,
  Layers,
  PanelLeft,
  Redo2,
  Square,
  Undo2,
} from 'lucide-react';
import { ConsolidatedSummary } from './components/ConsolidatedSummary';
import { HelpModal } from './components/HelpModal';
import { ProjectsSidebar } from './components/ProjectsSidebar';
import { SettingsAndBackupModal } from './components/SettingsAndBackupModal';
import { TimeLogTable } from './components/TimeLogTable';
import { consolidateEntries } from './domain/consolidation';
import {
  formatDurationExact,
  formatLiveClock,
  formatTimeDisplay,
  getStaleTimerInfo,
  parseTimeInput,
  toDateKey,
} from './domain/timeParser';
import { getMutedProjectColor } from './store/timeStore';
import { useTimeStore } from './store/useTimeStore';

export function App() {
  const {
    data,
    canUndo,
    canRedo,
    undo,
    redo,
    switchTask,
    stopEntry,
    reopenEntry,
    addManualEntry,
    updateEntry,
    deleteEntry,
    deleteZeroMinuteEntries,
    addProject,
    deleteProject,
    addTaskCode,
    deleteTaskCode,
    updateSettings,
    importData,
    loadSample,
    resetAll,
    lastBackupAt,
    recordBackupNow,
  } = useTimeStore();

  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [addingProjectOpen, setAddingProjectOpen] = useState(false);
  const [summaryOpen, setSummaryOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [highlightedProjectId, setHighlightedProjectId] = useState<string | null>(null);
  const [highlightedEntryId, setHighlightedEntryId] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [dismissedStaleIds, setDismissedStaleIds] = useState<Set<string>>(new Set());
  const [staleStopDraft, setStaleStopDraft] = useState<string>('');

  const sidebarSearchRef = useRef<HTMLInputElement>(null);
  const toastTimerRef = useRef<number | null>(null);

  const runningEntry = useMemo(
    () => data.entries.find((e) => e.endTimeMs === null) ?? null,
    [data.entries],
  );

  const runningProject = useMemo(
    () => (runningEntry ? data.projects.find((p) => p.id === runningEntry.projectId) : undefined),
    [runningEntry, data.projects],
  );

  const runningTaskCode = useMemo(
    () =>
      runningEntry && runningEntry.taskCodeId && runningProject
        ? runningProject.taskCodes.find((tc) => tc.id === runningEntry.taskCodeId)
        : undefined,
    [runningEntry, runningProject],
  );

  const todayKey = toDateKey(nowMs);

  const todaySummary = useMemo(
    () =>
      consolidateEntries({
        entries: data.entries,
        projects: data.projects,
        roundingMode: data.settings.roundingMode,
        startDateKey: todayKey,
        endDateKey: todayKey,
        includeLiveRunningNowMs: data.settings.includeLiveTimerInSummary ? nowMs : null,
      }),
    [
      data.entries,
      data.projects,
      data.settings.roundingMode,
      data.settings.includeLiveTimerInSummary,
      todayKey,
      nowMs,
    ],
  );

  const staleTimerInfo = useMemo(() => {
    if (!runningEntry || dismissedStaleIds.has(runningEntry.id)) return null;
    return getStaleTimerInfo(runningEntry.dateKey, runningEntry.startTimeMs, nowMs);
  }, [runningEntry, dismissedStaleIds, nowMs]);

  useEffect(() => {
    if (staleTimerInfo) {
      setStaleStopDraft(formatTimeDisplay(staleTimerInfo.suggestedStopMs, data.settings.timeFormat));
    }
  }, [runningEntry?.id, staleTimerInfo?.suggestedStopMs, data.settings.timeFormat]);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 3000);
  }, []);

  // Theme class sync
  useEffect(() => {
    document.documentElement.classList.toggle('dark', data.settings.theme === 'dark');
  }, [data.settings.theme]);

  // Live ticker only when an entry is actively running
  useEffect(() => {
    if (!runningEntry) return;
    setNowMs(Date.now());
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [runningEntry]);

  // Global keyboard shortcuts (Ctrl/Cmd+K, Ctrl/Cmd+Z, Ctrl/Cmd+Shift+Z)
  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      const mod = e.ctrlKey || e.metaKey;
      if (mod && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSidebarCollapsed(false);
        window.setTimeout(() => sidebarSearchRef.current?.focus(), 0);
        return;
      }

      const target = e.target as HTMLElement | null;
      const isTyping =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable);

      if (mod && !isTyping && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) {
          redo();
        } else {
          undo();
        }
      } else if (mod && !isTyping && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        redo();
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [undo, redo]);

  const runningElapsedSecs = runningEntry
    ? Math.max(0, Math.floor((nowMs - runningEntry.startTimeMs) / 1000))
    : 0;

  const handleStopWithShortCheck = (entryId: string) => {
    const target = data.entries.find((e) => e.id === entryId);
    stopEntry(entryId);
    if (target && Date.now() - target.startTimeMs < 15_000 && target.notes.trim() === '') {
      showToast('Cancelled short timer (<15s) · Ctrl+Z to restore');
    }
  };

  return (
    <div className="flex h-screen overflow-hidden bg-white text-neutral-900 transition-colors dark:bg-[#18181b] dark:text-neutral-100">
      {/* Unified Left Projects & Brand Sidebar */}
      <ProjectsSidebar
        collapsed={sidebarCollapsed}
        onCollapse={() => setSidebarCollapsed(true)}
        projects={data.projects}
        runningEntry={runningEntry}
        theme={data.settings.theme}
        searchInputRef={sidebarSearchRef}
        addingProjectOpen={addingProjectOpen}
        onSetAddingProjectOpen={setAddingProjectOpen}
        onSwitchTask={switchTask}
        onStopRunning={() => runningEntry && handleStopWithShortCheck(runningEntry.id)}
        onAddProject={addProject}
        onDeleteProject={deleteProject}
        onAddTaskCode={addTaskCode}
        onDeleteTaskCode={deleteTaskCode}
        onToggleTheme={() =>
          updateSettings({ theme: data.settings.theme === 'dark' ? 'light' : 'dark' })
        }
        onOpenSettings={() => setSettingsOpen(true)}
        onOpenHelp={() => setHelpOpen(true)}
      />

      {/* Main Unified Workspace Canvas */}
      <div className="flex min-w-0 flex-1 flex-col bg-white dark:bg-[#18181b]">
        {/* Integrated Top Workspace Bar */}
        <header className="flex h-14 shrink-0 items-center justify-between gap-3 border-b border-black/[0.06] px-8 lg:px-12 dark:border-white/[0.06]">
          <div className="flex min-w-0 items-center gap-3">
            {sidebarCollapsed && (
              <button
                type="button"
                onClick={() => setSidebarCollapsed(false)}
                title="Show projects sidebar"
                aria-label="Show projects sidebar"
                className="inline-flex items-center gap-2 rounded-lg bg-black/[0.04] px-2.5 py-1.5 text-xs font-medium text-neutral-700 transition hover:bg-black/[0.08] dark:bg-white/[0.06] dark:text-neutral-200 dark:hover:bg-white/[0.1]"
              >
                <PanelLeft className="h-4 w-4" />
                <Clock className="h-3.5 w-3.5" />
                <span>Projects</span>
              </button>
            )}

            {runningEntry ? (
              <div className="flex items-center gap-2.5 rounded-full bg-black/[0.04] px-3.5 py-1.5 text-sm ring-1 ring-black/[0.06] dark:bg-white/[0.05] dark:ring-white/[0.08]">
                <span
                  className="h-2 w-2 shrink-0 rounded-full ring-2 ring-emerald-500/45 ring-offset-1 ring-offset-white dark:ring-offset-[#18181b]"
                  style={{ backgroundColor: getMutedProjectColor(runningProject?.color) }}
                />
                <span className="truncate font-medium text-neutral-900 dark:text-neutral-100">
                  {runningProject?.name ?? 'Project'}
                </span>
                {runningTaskCode && (
                  <span className="hidden truncate text-neutral-500 sm:inline dark:text-neutral-400">
                    {runningTaskCode.code}
                  </span>
                )}
                <span className="tabular-nums font-semibold text-emerald-700 dark:text-emerald-300">
                  {formatLiveClock(runningElapsedSecs)}
                </span>
                <button
                  type="button"
                  onClick={() => handleStopWithShortCheck(runningEntry.id)}
                  className="ml-1 inline-flex items-center gap-1 rounded-full bg-neutral-900 px-2.5 py-0.5 text-xs font-medium text-white transition hover:bg-neutral-800 dark:bg-neutral-100 dark:text-neutral-900 dark:hover:bg-white"
                >
                  <Square className="h-2.5 w-2.5 fill-current" />
                  Stop
                </button>
              </div>
            ) : (
              <span className="text-sm font-medium text-neutral-500 dark:text-neutral-400">
                Time Log
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={undo}
              disabled={!canUndo}
              title="Undo (Ctrl+Z)"
              className="rounded-lg p-2 text-neutral-500 transition hover:bg-black/[0.04] hover:text-neutral-900 disabled:opacity-25 dark:text-neutral-400 dark:hover:bg-white/[0.06] dark:hover:text-neutral-100"
            >
              <Undo2 className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={redo}
              disabled={!canRedo}
              title="Redo (Ctrl+Shift+Z)"
              className="rounded-lg p-2 text-neutral-500 transition hover:bg-black/[0.04] hover:text-neutral-900 disabled:opacity-25 dark:text-neutral-400 dark:hover:bg-white/[0.06] dark:hover:text-neutral-100"
            >
              <Redo2 className="h-4 w-4" />
            </button>

            <div className="mx-1 h-4 w-px bg-black/[0.08] dark:bg-white/[0.08]" />

            <button
              type="button"
              onClick={() => setSummaryOpen((o) => !o)}
              aria-pressed={summaryOpen}
              className={`inline-flex items-center gap-2 rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                summaryOpen
                  ? 'bg-neutral-900 text-white dark:bg-neutral-100 dark:text-neutral-900'
                  : 'bg-black/[0.045] text-neutral-800 hover:bg-black/[0.08] dark:bg-white/[0.06] dark:text-neutral-200 dark:hover:bg-white/[0.1]'
              }`}
            >
              <Layers className="h-4 w-4" />
              <span>Summary</span>
              {todaySummary.totalDisplayHours > 0 && (
                <span
                  className={`tabular-nums rounded px-1.5 py-0.5 text-[11px] font-semibold ${
                    summaryOpen
                      ? 'bg-white/20 text-current dark:bg-black/15'
                      : 'bg-white text-neutral-900 dark:bg-[#26262c] dark:text-white'
                  }`}
                >
                  {todaySummary.totalDisplayHours.toFixed(1)}h
                </span>
              )}
            </button>
          </div>
        </header>

        {/* Full-Width Integrated Canvas */}
        <main className="flex-1 overflow-y-auto px-8 py-8 lg:px-12">
          <div className="w-full space-y-6">
            {/* Overnight / Long-Running Timer Guardrail */}
            {runningEntry && staleTimerInfo && (
              <div
                role="alert"
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-amber-500/10 px-5 py-3 text-xs text-amber-950 ring-1 ring-amber-500/25 dark:text-amber-100"
              >
                <div className="flex items-center gap-2.5">
                  <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
                  <span>
                    Timer for <strong>{runningProject?.name ?? 'Project'}</strong> has been running
                    since{' '}
                    <strong>
                      {runningEntry.dateKey}{' '}
                      {formatTimeDisplay(runningEntry.startTimeMs, data.settings.timeFormat)}
                    </strong>{' '}
                    ({formatDurationExact(staleTimerInfo.elapsedSeconds)}).
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <label className="flex items-center gap-1.5">
                    <span className="text-[11px] opacity-80">
                      Stop on {runningEntry.dateKey} at:
                    </span>
                    <input
                      type="text"
                      aria-label="Stop time for forgotten timer"
                      value={staleStopDraft}
                      onChange={(e) => setStaleStopDraft(e.target.value)}
                      className="tabular-nums w-20 rounded-md bg-white px-2 py-1 text-xs font-medium text-neutral-900 outline-none ring-1 ring-amber-500/40 dark:bg-[#1f1f24] dark:text-neutral-100"
                    />
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      const parsed = parseTimeInput(staleStopDraft, {
                        dateKey: runningEntry.dateKey,
                        role: 'end',
                        referenceMs: runningEntry.startTimeMs,
                      });
                      if (!parsed.ok || parsed.epochMs < runningEntry.startTimeMs) {
                        showToast('Enter a valid time after Start Time');
                        return;
                      }
                      stopEntry(runningEntry.id, parsed.epochMs);
                      showToast(
                        `Stopped entry at ${formatTimeDisplay(parsed.epochMs, data.settings.timeFormat)}`,
                      );
                    }}
                    className="rounded-md bg-amber-600 px-2.5 py-1 text-xs font-medium text-white transition hover:bg-amber-700"
                  >
                    Apply Stop Time
                  </button>
                  <button
                    type="button"
                    onClick={() => stopEntry(runningEntry.id)}
                    className="rounded-md bg-white px-2.5 py-1 text-xs font-medium text-amber-900 ring-1 ring-amber-500/30 transition hover:bg-amber-50 dark:bg-[#1f1f24] dark:text-amber-200"
                  >
                    Stop Now
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setDismissedStaleIds((prev) => new Set(prev).add(runningEntry.id))
                    }
                    className="rounded-md px-2 py-1 text-xs text-amber-800 hover:bg-amber-500/15 dark:text-amber-300"
                  >
                    Keep Running
                  </button>
                </div>
              </div>
            )}

            <TimeLogTable
              entries={data.entries}
              projects={data.projects}
              settings={data.settings}
              nowMs={nowMs}
              highlightedProjectId={highlightedProjectId}
              highlightedEntryId={highlightedEntryId}
              onUpdateEntry={updateEntry}
              onDeleteEntry={deleteEntry}
              onDeleteZeroMinuteEntries={(dk) => deleteZeroMinuteEntries(dk)}
              onStopEntry={handleStopWithShortCheck}
              onReopenEntry={(id) => {
                reopenEntry(id);
                showToast('Reopened entry timer');
              }}
              onInsertManualEntry={addManualEntry}
              onAddTaskCodeInline={(projectId, code, label) => {
                const tc = addTaskCode(projectId, { code, label });
                return tc.id;
              }}
              onCreateFirstProject={() => {
                setSidebarCollapsed(false);
                setAddingProjectOpen(true);
              }}
              onLoadSample={() => {
                loadSample();
                showToast('Loaded sample day');
              }}
              onShowToast={showToast}
            />
          </div>
        </main>
      </div>

      {/* Integrated Right Summary Sidebar */}
      <ConsolidatedSummary
        open={summaryOpen}
        onClose={() => setSummaryOpen(false)}
        entries={data.entries}
        projects={data.projects}
        settings={data.settings}
        nowMs={nowMs}
        onHighlightProject={setHighlightedProjectId}
        onHighlightEntry={setHighlightedEntryId}
      />

      {/* Utility Dialogs (accessed from Top-Left TimeFlow menu) */}
      <SettingsAndBackupModal
        open={settingsOpen}
        data={data}
        lastBackupAt={lastBackupAt}
        onClose={() => setSettingsOpen(false)}
        onUpdateSettings={updateSettings}
        onImportData={importData}
        onRecordBackup={recordBackupNow}
        onLoadSample={loadSample}
        onResetAll={resetAll}
        onShowToast={showToast}
      />

      <HelpModal open={helpOpen} onClose={() => setHelpOpen(false)} />

      {/* Toast */}
      {toast && (
        <div className="fixed bottom-5 left-1/2 z-50 -translate-x-1/2 rounded-full bg-neutral-900 px-4 py-2 text-xs font-medium text-white shadow-xl dark:bg-neutral-100 dark:text-neutral-900">
          {toast}
        </div>
      )}
    </div>
  );
}

export default App;

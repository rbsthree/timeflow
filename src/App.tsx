import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Clock,
  FileSpreadsheet,
  History,
  ListTodo,
  PanelLeft,
  Play,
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
import { useTimeStore } from './store/useTimeStore';

const SIDEBAR_COLLAPSED_KEY = 'timeflow.sidebarCollapsed.v1';

type WorkspaceTab = 'log' | 'summary' | 'previous';
const WORKSPACE_TAB_ORDER: WorkspaceTab[] = ['log', 'summary', 'previous'];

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
    startNewFromRow,
    addManualEntry,
    updateEntry,
    deleteEntry,
    deleteZeroMinuteEntries,
    addProject,
    updateProject,
    deleteProject,
    reorderProject,
    addGenre,
    updateGenre,
    deleteGenre,
    reorderGenre,
    addTaskCode,
    updateTaskCode,
    deleteTaskCode,
    reorderTaskCode,
    updateSettings,
    importData,
    loadSample,
    resetAll,
    lastBackupAt,
    saveFailed,
    recordBackupNow,
  } = useTimeStore();

  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(() => {
    try {
      return localStorage.getItem(SIDEBAR_COLLAPSED_KEY) === 'true';
    } catch {
      return false;
    }
  });
  const [manageMode, setManageMode] = useState(false);
  const [addingProjectOpen, setAddingProjectOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('log');
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [toast, setToast] = useState<{ msg: string; undoable?: boolean } | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [dismissedStaleIds, setDismissedStaleIds] = useState<Set<string>>(new Set());
  const [staleStopDraft, setStaleStopDraft] = useState<string>('');

  const sidebarSearchRef = useRef<HTMLInputElement>(null);
  const toastTimerRef = useRef<number | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(SIDEBAR_COLLAPSED_KEY, String(sidebarCollapsed));
    } catch {
      // Ignore storage errors
    }
  }, [sidebarCollapsed]);

  const runningEntry = useMemo(
    () => data.entries.find((e) => e.endTimeMs === null) ?? null,
    [data.entries],
  );

  const runningProject = useMemo(
    () =>
      runningEntry && runningEntry.projectId
        ? data.projects.find((p) => p.id === runningEntry.projectId)
        : undefined,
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

  const showToast = useCallback((msg: string, opts?: { undoable?: boolean }) => {
    setToast({ msg, undoable: opts?.undoable });
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 4000);
  }, []);

  // Theme class sync
  useEffect(() => {
    document.documentElement.classList.toggle('dark', data.settings.theme === 'dark');
  }, [data.settings.theme]);

  // Every second while a timer runs; otherwise often enough for "Today" to roll over at midnight
  const isRunning = runningEntry !== null;
  useEffect(() => {
    const tick = () => setNowMs(Date.now());
    tick();
    const id = window.setInterval(tick, isRunning ? 1000 : 30_000);
    window.addEventListener('focus', tick);
    return () => {
      window.clearInterval(id);
      window.removeEventListener('focus', tick);
    };
  }, [isRunning]);

  const lastStoppedEntry = useMemo(
    () =>
      data.entries.reduce<(typeof data.entries)[number] | null>(
        (latest, e) =>
          e.endTimeMs !== null &&
          (e.projectId || e.projectNameSnapshot) &&
          (!latest || e.endTimeMs > latest.endTimeMs!)
            ? e
            : latest,
        null,
      ),
    [data.entries],
  );

  // Global keyboard shortcuts (Ctrl/Cmd+K, Ctrl/Cmd+Z, Ctrl/Cmd+Shift+Z, Left/Right tab switch)
  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      const mod = e.ctrlKey || e.metaKey;
      if (mod && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSidebarCollapsed(false);
        setManageMode(false);
        window.setTimeout(() => sidebarSearchRef.current?.focus(), 0);
        return;
      }

      const target = e.target as HTMLElement | null;
      const isTyping =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);

      if (
        !isTyping &&
        !mod &&
        !e.altKey &&
        !e.shiftKey &&
        !settingsOpen &&
        !helpOpen &&
        (e.key === 'ArrowLeft' || e.key === 'ArrowRight')
      ) {
        e.preventDefault();
        setActiveTab((curr) => {
          const idx = WORKSPACE_TAB_ORDER.indexOf(curr);
          const nextIdx =
            e.key === 'ArrowRight'
              ? Math.min(WORKSPACE_TAB_ORDER.length - 1, idx + 1)
              : Math.max(0, idx - 1);
          return WORKSPACE_TAB_ORDER[nextIdx];
        });
        return;
      }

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
  }, [undo, redo, settingsOpen, helpOpen]);

  const runningElapsedSecs = runningEntry
    ? Math.max(0, Math.floor((nowMs - runningEntry.startTimeMs) / 1000))
    : 0;

  const handleStopWithFeedback = (entryId: string) => {
    const target = data.entries.find((e) => e.id === entryId);
    stopEntry(entryId);
    if (target && Date.now() - target.startTimeMs < 15_000 && target.notes.trim() === '') {
      showToast('Cancelled short timer (under 15s)', { undoable: true });
    } else {
      showToast('Timer stopped', { undoable: true });
    }
  };

  const handleStartNewFromEntry = (id: string) => {
    const src = data.entries.find((e) => e.id === id);
    startNewFromRow(id);
    showToast(`Started new timer for ${src ? describeEntry(src).project : 'entry'}`, {
      undoable: true,
    });
  };

  const describeEntry = (entry: (typeof data.entries)[number]) => {
    const proj = data.projects.find((p) => p.id === entry.projectId);
    const tc = proj?.taskCodes.find((t) => t.id === entry.taskCodeId);
    return {
      project: proj?.name ?? entry.projectNameSnapshot ?? 'entry',
      code: tc?.code ?? entry.taskCodeSnapshot,
    };
  };

  const handleSwitchTask = (projectId: string, taskCodeId: string | null) => {
    if (
      runningEntry &&
      runningEntry.projectId === projectId &&
      runningEntry.taskCodeId === taskCodeId
    ) {
      return;
    }
    switchTask(projectId, taskCodeId);
    const proj = data.projects.find((p) => p.id === projectId);
    const tc = taskCodeId ? proj?.taskCodes.find((t) => t.id === taskCodeId) : undefined;
    showToast(`Started tracking ${proj?.name ?? 'project'}${tc ? ` (${tc.code})` : ''}`);
  };

  const hasProjects = data.projects.some((p) => !p.archived);

  return (
    <div className="flex h-screen overflow-hidden bg-white text-neutral-900 transition-colors dark:bg-[#18181b] dark:text-neutral-100">
      {/* Left Sidebar: Projects & Activity Selection / Manage Mode */}
      <ProjectsSidebar
        collapsed={sidebarCollapsed}
        onCollapse={() => setSidebarCollapsed(true)}
        projects={data.projects}
        entries={data.entries}
        runningEntry={runningEntry}
        theme={data.settings.theme}
        searchInputRef={sidebarSearchRef}
        manageMode={manageMode}
        onSetManageMode={setManageMode}
        addingProjectOpen={addingProjectOpen}
        onSetAddingProjectOpen={setAddingProjectOpen}
        onSwitchTask={handleSwitchTask}
        onAddProject={addProject}
        onUpdateProject={updateProject}
        onDeleteProject={deleteProject}
        onReorderProject={reorderProject}
        onAddGenre={addGenre}
        onUpdateGenre={updateGenre}
        onDeleteGenre={deleteGenre}
        onReorderGenre={reorderGenre}
        onAddTaskCode={addTaskCode}
        onUpdateTaskCode={updateTaskCode}
        onDeleteTaskCode={deleteTaskCode}
        onReorderTaskCode={reorderTaskCode}
        onToggleTheme={() =>
          updateSettings({ theme: data.settings.theme === 'dark' ? 'light' : 'dark' })
        }
        onOpenSettings={() => setSettingsOpen(true)}
        onOpenHelp={() => setHelpOpen(true)}
        onShowToast={showToast}
      />

      {/* Main Workspace */}
      <div className="flex min-w-0 flex-1 flex-col bg-white dark:bg-[#19191d]">
        {/* Primary Top Navigation Bar (continuous h-14 hairline aligned with sidebar) */}
        <header className="flex h-14 shrink-0 items-center justify-between gap-4 border-b border-black/[0.06] px-6 lg:px-10 dark:border-white/[0.06]">
          <div className="flex items-center gap-3">
            {sidebarCollapsed && (
              <button
                type="button"
                onClick={() => setSidebarCollapsed(false)}
                title="Show projects sidebar"
                aria-label="Show projects sidebar"
                className="inline-flex items-center gap-2 rounded-lg bg-black/[0.045] px-3 py-1.5 text-xs font-medium text-neutral-800 transition hover:bg-black/[0.08] dark:bg-white/[0.07] dark:text-neutral-200 dark:hover:bg-white/[0.12]"
              >
                <PanelLeft className="h-4 w-4" />
                <span>Projects</span>
              </button>
            )}

            {/* Workspace Switcher */}
            <nav
              aria-label="Workspace views"
              className="inline-flex rounded-lg bg-black/[0.045] p-1 dark:bg-white/[0.05]"
            >
              {(
                [
                  { id: 'log', label: 'Time Log', icon: ListTodo },
                  { id: 'summary', label: 'Timesheet Summary', icon: FileSpreadsheet },
                  { id: 'previous', label: 'Previous Entries', icon: History },
                ] as const
              ).map(({ id, label, icon: Icon }) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setActiveTab(id)}
                  aria-current={activeTab === id ? 'page' : undefined}
                  className={`inline-flex items-center gap-2 rounded-md px-3 py-1 text-xs font-medium transition ${
                    activeTab === id
                      ? 'bg-white text-neutral-900 shadow-xs dark:bg-[#25252b] dark:text-white'
                      : 'text-neutral-600 hover:text-neutral-900 dark:text-neutral-400 dark:hover:text-neutral-100'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {label}
                  {id === 'summary' && todaySummary.totalDisplayHours > 0 && (
                    <span className="tabular-nums text-[11px] font-semibold text-neutral-500 dark:text-neutral-400">
                      {todaySummary.totalDisplayHours.toFixed(1)}h
                    </span>
                  )}
                </button>
              ))}
            </nav>
          </div>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={undo}
              disabled={!canUndo}
              title="Undo (Ctrl+Z)"
              aria-label="Undo"
              className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium text-neutral-600 transition hover:bg-black/[0.045] hover:text-neutral-900 disabled:opacity-30 dark:text-neutral-400 dark:hover:bg-white/[0.06] dark:hover:text-neutral-100"
            >
              <Undo2 className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Undo</span>
            </button>
            <button
              type="button"
              onClick={redo}
              disabled={!canRedo}
              title="Redo (Ctrl+Shift+Z)"
              aria-label="Redo"
              className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium text-neutral-600 transition hover:bg-black/[0.045] hover:text-neutral-900 disabled:opacity-30 dark:text-neutral-400 dark:hover:bg-white/[0.06] dark:hover:text-neutral-100"
            >
              <Redo2 className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Redo</span>
            </button>
          </div>
        </header>

        {/* Main Workspace Content (top-aligned so the timer bar stays put when switching tabs) */}
        <main className="flex flex-1 flex-col overflow-y-auto overflow-x-hidden px-6 py-8 pb-[8vh] lg:px-12">
          <div className="mx-auto w-full max-w-[1120px] space-y-6">
            {saveFailed && (
              <div
                role="alert"
                className="rounded-xl bg-rose-500/[0.08] px-5 py-3.5 text-xs text-rose-950 ring-1 ring-rose-500/25 dark:text-rose-100"
              >
                <strong>Your latest changes could not be saved</strong> because browser storage is
                full. Export a backup from Preferences before closing TimeFlow.
              </div>
            )}

            {/* Authoritative Active Timer Bar */}
            {(runningEntry || hasProjects) && (
              <div
                aria-label="Active timer"
                className={`rounded-xl px-4 py-3 transition ${
                  runningEntry
                    ? 'bg-emerald-500/[0.08] ring-1 ring-emerald-500/20 dark:bg-emerald-500/[0.09]'
                    : 'bg-black/[0.025] dark:bg-white/[0.03]'
                }`}
              >
                {runningEntry ? (
                  <div className="flex flex-wrap items-center justify-between gap-4">
                    <div className="flex min-w-0 items-center gap-3">
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/15 px-2.5 py-1 text-xs font-semibold text-emerald-800 dark:text-emerald-200">
                        <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-500" />
                        Tracking
                      </span>
                      <div className="min-w-0">
                        <span className="text-[15px] font-semibold text-neutral-900 dark:text-white">
                          {runningProject?.name ?? runningEntry.projectNameSnapshot ?? 'Unassigned entry'}
                        </span>
                        {(runningTaskCode || runningEntry.taskCodeSnapshot) && (
                          <span className="ml-2 text-sm text-neutral-600 dark:text-neutral-300">
                            {runningTaskCode?.code ?? runningEntry.taskCodeSnapshot}
                            {(runningTaskCode?.label || runningEntry.taskLabelSnapshot) && (
                              <span className="text-neutral-400 dark:text-neutral-500">
                                {' '}
                                — {runningTaskCode?.label ?? runningEntry.taskLabelSnapshot}
                              </span>
                            )}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-4">
                      <span className="tabular-nums text-lg font-semibold text-emerald-800 dark:text-emerald-200">
                        {formatLiveClock(runningElapsedSecs)}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleStopWithFeedback(runningEntry.id)}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-neutral-900 px-3.5 py-1.5 text-xs font-medium text-white shadow-xs transition hover:bg-neutral-800 dark:bg-neutral-100 dark:text-neutral-900 dark:hover:bg-white"
                      >
                        <Square className="h-3 w-3 fill-current" />
                        Stop Timer
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="flex min-h-7 flex-wrap items-center justify-between gap-3 text-xs text-neutral-500 dark:text-neutral-400">
                    <span className="flex items-center gap-2">
                      <Clock className="h-3.5 w-3.5" />
                      No timer running — select a project or task in the sidebar to start.
                    </span>
                    {lastStoppedEntry && (
                      <button
                        type="button"
                        onClick={() => handleStartNewFromEntry(lastStoppedEntry.id)}
                        title="Start a new timer for the last thing you tracked"
                        className="inline-flex items-center gap-1.5 rounded-lg bg-neutral-900 px-3 py-1.5 font-medium text-white shadow-xs transition hover:bg-neutral-800 dark:bg-neutral-100 dark:text-neutral-900 dark:hover:bg-white"
                      >
                        <Play className="h-3 w-3 fill-current" />
                        Resume{' '}
                        {[
                          describeEntry(lastStoppedEntry).project,
                          describeEntry(lastStoppedEntry).code,
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </button>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* Overnight / Long-Running Timer Guardrail */}
            {runningEntry && staleTimerInfo && (
              <div
                role="alert"
                className="flex w-full flex-wrap items-center justify-between gap-3 rounded-xl bg-rose-500/[0.08] px-5 py-3.5 text-xs text-rose-950 ring-1 ring-rose-500/25 dark:text-rose-100"
              >
                <div className="flex items-center gap-2.5">
                  <AlertTriangle className="h-4 w-4 shrink-0 text-rose-600 dark:text-rose-400" />
                  <span>
                    Timer for{' '}
                    <strong>{runningProject?.name ?? runningEntry.projectNameSnapshot ?? 'Project'}</strong>{' '}
                    has been running since{' '}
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
                      className="tabular-nums w-20 rounded-md bg-white px-2 py-1 text-xs font-medium text-neutral-900 outline-none ring-1 ring-rose-500/35 dark:bg-[#1f1f24] dark:text-neutral-100"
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
                        showToast('Enter a valid time after the start time');
                        return;
                      }
                      stopEntry(runningEntry.id, parsed.epochMs);
                      showToast(
                        `Stopped entry at ${formatTimeDisplay(parsed.epochMs, data.settings.timeFormat)}`,
                        { undoable: true },
                      );
                    }}
                    className="rounded-md bg-rose-600 px-2.5 py-1 text-xs font-medium text-white transition hover:bg-rose-700"
                  >
                    Apply Stop Time
                  </button>
                  <button
                    type="button"
                    onClick={() => stopEntry(runningEntry.id)}
                    className="rounded-md bg-white px-2.5 py-1 text-xs font-medium text-rose-900 ring-1 ring-rose-500/30 transition hover:bg-rose-50 dark:bg-[#1f1f24] dark:text-rose-200"
                  >
                    Stop Now
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setDismissedStaleIds((prev) => new Set(prev).add(runningEntry.id))
                    }
                    className="rounded-md px-2 py-1 text-xs text-rose-800 hover:bg-rose-500/15 dark:text-rose-300"
                  >
                    Keep Running
                  </button>
                </div>
              </div>
            )}

            {activeTab === 'summary' ? (
              <ConsolidatedSummary
                entries={data.entries}
                projects={data.projects}
                settings={data.settings}
                nowMs={nowMs}
                onShowToast={showToast}
              />
            ) : (
              <TimeLogTable
                scope={activeTab === 'previous' ? 'previous' : 'today'}
                entries={data.entries}
                projects={data.projects}
                settings={data.settings}
                nowMs={nowMs}
                onUpdateEntry={updateEntry}
                onDeleteEntry={deleteEntry}
                onDeleteZeroMinuteEntries={(dk) => deleteZeroMinuteEntries(dk)}
                onReopenEntry={(id) => {
                  reopenEntry(id);
                  showToast('Reopened entry timer', { undoable: true });
                }}
                onStartNewFromEntry={handleStartNewFromEntry}
                onInsertManualEntry={addManualEntry}
                onCreateFirstProject={() => {
                  setSidebarCollapsed(false);
                  setManageMode(true);
                  setAddingProjectOpen(true);
                }}
                onLoadSample={() => {
                  loadSample();
                  showToast('Sample data loaded');
                }}
                onOpenPreviousEntries={() => setActiveTab('previous')}
                onShowToast={showToast}
              />
            )}
          </div>
        </main>
      </div>

      {/* Utility Dialogs */}
      <SettingsAndBackupModal
        open={settingsOpen}
        data={data}
        lastBackupAt={lastBackupAt}
        onClose={() => setSettingsOpen(false)}
        onUpdateSettings={updateSettings}
        onImportData={importData}
        onRecordBackup={recordBackupNow}
        onLoadSample={() => {
          loadSample();
          showToast('Sample data loaded');
        }}
        onResetAll={() => {
          resetAll();
          showToast('Workspace cleared', { undoable: true });
        }}
        onShowToast={showToast}
      />

      <HelpModal open={helpOpen} onClose={() => setHelpOpen(false)} />

      {/* Action Feedback Toast with Inline Undo */}
      {toast && (
        <div
          role="status"
          className="fixed bottom-5 left-1/2 z-50 flex -translate-x-1/2 items-center gap-3 rounded-full bg-neutral-900 px-4 py-2 text-xs font-medium text-white shadow-xl dark:bg-neutral-100 dark:text-neutral-900"
        >
          <span>{toast.msg}</span>
          {toast.undoable && canUndo && (
            <button
              type="button"
              onClick={() => {
                undo();
                setToast(null);
              }}
              className="rounded-full bg-white/15 px-2.5 py-0.5 text-[11px] font-semibold transition hover:bg-white/25 dark:bg-black/10 dark:hover:bg-black/20"
            >
              Undo
            </button>
          )}
        </div>
      )}
    </div>
  );
}

export default App;

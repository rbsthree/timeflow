import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Clock,
  FolderKanban,
  HelpCircle,
  Moon,
  Play,
  Redo2,
  RotateCcw,
  Settings,
  Square,
  Sun,
  Undo2,
} from 'lucide-react';
import { ConsolidatedSummary } from './components/ConsolidatedSummary';
import { HelpModal } from './components/HelpModal';
import { ProjectsModal } from './components/ProjectsModal';
import { QuickSwitchBar } from './components/QuickSwitchBar';
import { SettingsAndBackupModal } from './components/SettingsAndBackupModal';
import { TimeLogTable } from './components/TimeLogTable';
import { formatLiveClock, formatTimeDisplay, toDateKey } from './domain/timeParser';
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
    addProject,
    updateProject,
    deleteProject,
    addTaskCode,
    updateTaskCode,
    deleteTaskCode,
    updateSettings,
    importData,
    loadSample,
    resetAll,
  } = useTimeStore();

  const [projectsOpen, setProjectsOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [highlightedProjectId, setHighlightedProjectId] = useState<string | null>(null);
  const [highlightedEntryId, setHighlightedEntryId] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());

  const quickInputRef = useRef<HTMLInputElement>(null);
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

  const lastStoppedToday = useMemo(() => {
    if (runningEntry) return null;
    const todayKey = toDateKey(nowMs);
    const completedToday = data.entries
      .filter((e) => e.dateKey === todayKey && e.endTimeMs !== null)
      .sort((a, b) => (b.endTimeMs ?? 0) - (a.endTimeMs ?? 0));
    return completedToday[0] ?? null;
  }, [runningEntry, data.entries, nowMs]);

  const lastStoppedProject = useMemo(
    () =>
      lastStoppedToday
        ? data.projects.find((p) => p.id === lastStoppedToday.projectId)
        : undefined,
    [lastStoppedToday, data.projects],
  );

  const lastStoppedTaskCode = useMemo(
    () =>
      lastStoppedToday && lastStoppedToday.taskCodeId && lastStoppedProject
        ? lastStoppedProject.taskCodes.find((tc) => tc.id === lastStoppedToday.taskCodeId)
        : undefined,
    [lastStoppedToday, lastStoppedProject],
  );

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
        quickInputRef.current?.focus();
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

  return (
    <div className="flex min-h-screen flex-col bg-slate-50 text-slate-900 transition-colors dark:bg-slate-950 dark:text-slate-100">
      {/* Top Header */}
      <header className="border-b border-slate-200/80 bg-white/90 backdrop-blur-sm dark:border-slate-800 dark:bg-slate-900/90">
        <div className="mx-auto flex max-w-[1520px] flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-2">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-600 text-white shadow-xs">
                <Clock className="h-4 w-4" />
              </div>
              <span className="text-base font-semibold tracking-tight text-slate-900 dark:text-white">
                TimeFlow
              </span>
            </div>

            {/* Live Running Pill OR Instant Resume Pill */}
            {runningEntry ? (
              <div className="flex items-center gap-2 rounded-full border border-emerald-500/30 bg-emerald-50 px-3.5 py-1.5 text-xs dark:border-emerald-500/30 dark:bg-emerald-950/50">
                <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-500" />
                <span className="font-medium text-emerald-900 dark:text-emerald-100">
                  {runningProject?.name ?? 'Project'}
                </span>
                {runningTaskCode && (
                  <span className="text-emerald-700/80 dark:text-emerald-300/80">
                    · {runningTaskCode.code}
                  </span>
                )}
                <span className="tabular-nums font-semibold text-emerald-700 dark:text-emerald-300">
                  {formatLiveClock(runningElapsedSecs)}
                </span>
                <button
                  type="button"
                  onClick={() => stopEntry(runningEntry.id)}
                  className="ml-1 inline-flex items-center gap-1 rounded-full bg-emerald-600 px-2.5 py-0.5 text-[11px] font-medium text-white transition hover:bg-emerald-700"
                >
                  <Square className="h-2.5 w-2.5 fill-current" />
                  Stop
                </button>
              </div>
            ) : lastStoppedToday ? (
              <div className="flex flex-wrap items-center gap-2 rounded-full border border-slate-200 bg-slate-100/80 px-3.5 py-1 text-xs dark:border-slate-700 dark:bg-slate-800/80">
                <span className="text-slate-500 dark:text-slate-400">
                  Last:{' '}
                  <strong className="font-medium text-slate-800 dark:text-slate-200">
                    {lastStoppedProject?.name ?? 'Project'}
                  </strong>
                  {lastStoppedTaskCode ? ` · ${lastStoppedTaskCode.code}` : ''}{' '}
                  <span className="tabular-nums text-[11px]">
                    (stopped {formatTimeDisplay(lastStoppedToday.endTimeMs, data.settings.timeFormat)})
                  </span>
                </span>
                <button
                  type="button"
                  onClick={() => {
                    reopenEntry(lastStoppedToday.id);
                    showToast('Resumed previous block');
                  }}
                  title="Continue the same entry (removes End Time as if you hadn't stopped)"
                  className="inline-flex items-center gap-1 rounded-full bg-indigo-600 px-2.5 py-0.5 text-[11px] font-medium text-white transition hover:bg-indigo-700"
                >
                  <RotateCcw className="h-2.5 w-2.5" />
                  Resume Block
                </button>
                <button
                  type="button"
                  onClick={() =>
                    switchTask(lastStoppedToday.projectId, lastStoppedToday.taskCodeId)
                  }
                  title="Start a brand-new block right now with this project & code"
                  className="inline-flex items-center gap-1 rounded-full border border-slate-300 bg-white px-2.5 py-0.5 text-[11px] font-medium text-slate-700 transition hover:bg-slate-50 dark:border-slate-600 dark:bg-slate-700 dark:text-slate-100 dark:hover:bg-slate-600"
                >
                  <Play className="h-2.5 w-2.5 fill-current" />
                  Start New
                </button>
              </div>
            ) : (
              <span className="hidden text-xs text-slate-400 sm:inline dark:text-slate-500">
                Ready — pick a project to start tracking
              </span>
            )}
          </div>

          {/* Right Controls */}
          <div className="flex items-center gap-1.5">
            <div className="flex items-center rounded-lg border border-slate-200 bg-slate-50/70 p-0.5 dark:border-slate-800 dark:bg-slate-800/60">
              <button
                type="button"
                onClick={undo}
                disabled={!canUndo}
                title="Undo (Ctrl+Z)"
                className="rounded-md p-1.5 text-slate-600 transition hover:bg-white disabled:opacity-30 dark:text-slate-300 dark:hover:bg-slate-700"
              >
                <Undo2 className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={redo}
                disabled={!canRedo}
                title="Redo (Ctrl+Shift+Z)"
                className="rounded-md p-1.5 text-slate-600 transition hover:bg-white disabled:opacity-30 dark:text-slate-300 dark:hover:bg-slate-700"
              >
                <Redo2 className="h-3.5 w-3.5" />
              </button>
            </div>

            <button
              type="button"
              onClick={() => setProjectsOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              <FolderKanban className="h-3.5 w-3.5 text-indigo-500" />
              Projects &amp; Codes
            </button>

            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              title="Preferences & Backups"
              aria-label="Preferences and Backups"
              className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-600 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
            >
              <Settings className="h-3.5 w-3.5" />
            </button>

            <button
              type="button"
              onClick={() =>
                updateSettings({ theme: data.settings.theme === 'dark' ? 'light' : 'dark' })
              }
              title="Toggle light/dark theme"
              aria-label="Toggle theme"
              className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-600 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
            >
              {data.settings.theme === 'dark' ? (
                <Sun className="h-3.5 w-3.5" />
              ) : (
                <Moon className="h-3.5 w-3.5" />
              )}
            </button>

            <button
              type="button"
              onClick={() => setHelpOpen(true)}
              title="Shortcuts & Tips"
              aria-label="Help and shortcuts"
              className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-600 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
            >
              <HelpCircle className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto flex w-full max-w-[1520px] flex-1 flex-col gap-5 px-4 py-5 sm:px-6">
        <QuickSwitchBar
          projects={data.projects}
          runningEntry={runningEntry}
          onSwitchTask={switchTask}
          onStopRunning={() => runningEntry && stopEntry(runningEntry.id)}
          onOpenProjects={() => setProjectsOpen(true)}
          onLoadSample={() => {
            loadSample();
            showToast('Loaded sample day — notice P1 & P2 consolidate cleanly on the right');
          }}
          quickInputRef={quickInputRef}
        />

        <div className="grid flex-1 grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1.65fr)_minmax(360px,1fr)] lg:items-stretch">
          <TimeLogTable
            entries={data.entries}
            projects={data.projects}
            settings={data.settings}
            nowMs={nowMs}
            highlightedProjectId={highlightedProjectId}
            highlightedEntryId={highlightedEntryId}
            onUpdateEntry={updateEntry}
            onDeleteEntry={deleteEntry}
            onStopEntry={(id) => stopEntry(id)}
            onReopenEntry={(id) => {
              reopenEntry(id);
              showToast('Reopened entry timer');
            }}
            onResumeTask={switchTask}
            onInsertManualEntry={addManualEntry}
            onAddTaskCodeInline={(projectId, code, label) => {
              const tc = addTaskCode(projectId, { code, label });
              return tc.id;
            }}
            onShowToast={showToast}
          />

          <ConsolidatedSummary
            entries={data.entries}
            projects={data.projects}
            settings={data.settings}
            nowMs={nowMs}
            onHighlightProject={setHighlightedProjectId}
            onHighlightEntry={setHighlightedEntryId}
          />
        </div>
      </main>

      {/* Drawers / Modals */}
      <ProjectsModal
        open={projectsOpen}
        projects={data.projects}
        onClose={() => setProjectsOpen(false)}
        onAddProject={addProject}
        onUpdateProject={updateProject}
        onDeleteProject={deleteProject}
        onAddTaskCode={addTaskCode}
        onUpdateTaskCode={updateTaskCode}
        onDeleteTaskCode={deleteTaskCode}
      />

      <SettingsAndBackupModal
        open={settingsOpen}
        data={data}
        onClose={() => setSettingsOpen(false)}
        onUpdateSettings={updateSettings}
        onImportData={importData}
        onLoadSample={loadSample}
        onResetAll={resetAll}
        onShowToast={showToast}
      />

      <HelpModal open={helpOpen} onClose={() => setHelpOpen(false)} />

      {/* Toast */}
      {toast && (
        <div className="fixed bottom-4 left-1/2 z-50 -translate-x-1/2 rounded-full bg-slate-900 px-4 py-2 text-xs font-medium text-white shadow-lg dark:bg-slate-100 dark:text-slate-900">
          {toast}
        </div>
      )}
    </div>
  );
}

export default App;

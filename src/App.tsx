import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Clock,
  FolderKanban,
  GripHorizontal,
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
  const mainAreaRef = useRef<HTMLElement>(null);
  const workspaceRef = useRef<HTMLDivElement>(null);

  const [savedOffsetY, setSavedOffsetY] = useState<number>(() => {
    try {
      const raw = localStorage.getItem('timeflow.layoutOffsetY.v1');
      const n = raw ? Number(raw) : 0;
      return Number.isFinite(n) ? n : 0;
    } catch {
      return 0;
    }
  });
  const [maxTravelY, setMaxTravelY] = useState<number>(0);
  const [isDraggingLayout, setIsDraggingLayout] = useState(false);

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

  // Measure available vertical centering slack so dragging never clips off-screen
  useEffect(() => {
    const updateBounds = () => {
      const mainEl = mainAreaRef.current;
      const workEl = workspaceRef.current;
      if (!mainEl || !workEl) return;
      const slack = Math.max(0, Math.floor((mainEl.clientHeight - workEl.offsetHeight - 32) / 2));
      setMaxTravelY(slack);
    };
    updateBounds();
    const ro = new ResizeObserver(updateBounds);
    if (mainAreaRef.current) ro.observe(mainAreaRef.current);
    if (workspaceRef.current) ro.observe(workspaceRef.current);
    window.addEventListener('resize', updateBounds);
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', updateBounds);
    };
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem('timeflow.layoutOffsetY.v1', String(savedOffsetY));
    } catch {
      // Ignore storage errors
    }
  }, [savedOffsetY]);

  const effectiveOffsetY = Math.max(-maxTravelY, Math.min(maxTravelY, savedOffsetY));

  const handleDragStart = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    const startClientY = e.clientY;
    const startOffset = effectiveOffsetY;
    setIsDraggingLayout(true);

    const onMove = (ev: PointerEvent) => {
      const next = startOffset + (ev.clientY - startClientY);
      setSavedOffsetY(Math.max(-maxTravelY, Math.min(maxTravelY, Math.round(next))));
    };
    const onUp = () => {
      setIsDraggingLayout(false);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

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
    <div className="flex min-h-screen flex-col bg-neutral-100 text-neutral-900 transition-colors dark:bg-neutral-950 dark:text-neutral-100">
      {/* Main Content (positioned slightly above vertical center via pb-[10vh], draggable) */}
      <main
        ref={mainAreaRef}
        className="mx-auto flex w-full max-w-[1600px] flex-1 flex-col px-4 pt-4 pb-[10vh] sm:px-6"
      >
        <div
          ref={workspaceRef}
          style={{
            transform: effectiveOffsetY !== 0 ? `translateY(${effectiveOffsetY}px)` : undefined,
          }}
          className={`my-auto w-full space-y-3.5 ${isDraggingLayout ? 'select-none' : 'transition-transform duration-150 ease-out'}`}
        >
          {/* Subtle Drag Handle */}
          <div className="flex items-center justify-center gap-2">
            <div
              role="slider"
              aria-label="Drag vertically to reposition workspace"
              aria-valuenow={effectiveOffsetY}
              tabIndex={0}
              onPointerDown={handleDragStart}
              onDoubleClick={() => setSavedOffsetY(0)}
              onKeyDown={(e) => {
                if (e.key === 'ArrowUp') {
                  e.preventDefault();
                  setSavedOffsetY((v) => Math.max(-maxTravelY, v - 20));
                } else if (e.key === 'ArrowDown') {
                  e.preventDefault();
                  setSavedOffsetY((v) => Math.min(maxTravelY, v + 20));
                } else if (e.key === '0' || e.key === 'Escape') {
                  setSavedOffsetY(0);
                }
              }}
              title="Drag to move workspace up or down · Double-click to reset"
              className="group inline-flex cursor-grab items-center gap-1.5 rounded-full border border-transparent px-3 py-0.5 text-neutral-400 transition hover:border-neutral-300 hover:bg-white hover:text-neutral-600 hover:shadow-xs active:cursor-grabbing dark:text-neutral-600 dark:hover:border-neutral-800 dark:hover:bg-neutral-900 dark:hover:text-neutral-300"
            >
              <GripHorizontal className="h-4 w-4" />
              <span className="hidden text-[11px] font-medium group-hover:inline">
                Drag to position
              </span>
            </div>
            {effectiveOffsetY !== 0 && (
              <button
                type="button"
                onClick={() => setSavedOffsetY(0)}
                className="rounded-full px-2 py-0.5 text-[11px] font-medium text-neutral-500 transition hover:bg-neutral-200 hover:text-neutral-900 dark:text-neutral-400 dark:hover:bg-neutral-800 dark:hover:text-neutral-100"
              >
                Reset position
              </button>
            )}
          </div>

          {/* Unified Top Banner (moves with workspace) */}
          <header className="rounded-xl border border-neutral-200 bg-white px-5 py-3.5 shadow-xs dark:border-neutral-800 dark:bg-neutral-900">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-3.5">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-neutral-900 text-white shadow-xs dark:bg-neutral-100 dark:text-neutral-900">
                    <Clock className="h-4 w-4" />
                  </div>
                  <span className="text-base font-semibold tracking-tight text-neutral-900 dark:text-white">
                    TimeFlow
                  </span>
                </div>

                {/* Live Running Pill OR Instant Resume Pill */}
                {runningEntry ? (
                  <div className="flex items-center gap-2.5 rounded-full border border-emerald-500/35 bg-emerald-50 px-3.5 py-1.5 text-[13px] dark:border-emerald-500/30 dark:bg-emerald-950/50">
                    <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-500" />
                    <span className="font-medium text-emerald-950 dark:text-emerald-100">
                      {runningProject?.name ?? 'Project'}
                    </span>
                    {runningTaskCode && (
                      <span className="text-emerald-800/80 dark:text-emerald-300/80">
                        · {runningTaskCode.code}
                      </span>
                    )}
                    <span className="tabular-nums font-semibold text-emerald-700 dark:text-emerald-300">
                      {formatLiveClock(runningElapsedSecs)}
                    </span>
                    <button
                      type="button"
                      onClick={() => stopEntry(runningEntry.id)}
                      className="ml-1 inline-flex items-center gap-1 rounded-full bg-emerald-600 px-2.5 py-0.5 text-xs font-medium text-white transition hover:bg-emerald-700"
                    >
                      <Square className="h-2.5 w-2.5 fill-current" />
                      Stop
                    </button>
                  </div>
                ) : lastStoppedToday ? (
                  <div className="flex flex-wrap items-center gap-2 rounded-full border border-neutral-200 bg-neutral-100 px-3.5 py-1.5 text-xs dark:border-neutral-700 dark:bg-neutral-800">
                    <span className="text-neutral-600 dark:text-neutral-300">
                      Last:{' '}
                      <strong className="font-medium text-neutral-900 dark:text-white">
                        {lastStoppedProject?.name ?? 'Project'}
                      </strong>
                      {lastStoppedTaskCode ? ` · ${lastStoppedTaskCode.code}` : ''}{' '}
                      <span className="tabular-nums text-[11px] text-neutral-500 dark:text-neutral-400">
                        (stopped{' '}
                        {formatTimeDisplay(lastStoppedToday.endTimeMs, data.settings.timeFormat)})
                      </span>
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        reopenEntry(lastStoppedToday.id);
                        showToast('Resumed previous block');
                      }}
                      title="Continue the same entry (removes End Time as if you hadn't stopped)"
                      className="inline-flex items-center gap-1 rounded-full bg-neutral-900 px-2.5 py-0.5 text-[11px] font-medium text-white transition hover:bg-neutral-800 dark:bg-neutral-100 dark:text-neutral-900 dark:hover:bg-white"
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
                      className="inline-flex items-center gap-1 rounded-full border border-neutral-300 bg-white px-2.5 py-0.5 text-[11px] font-medium text-neutral-700 transition hover:bg-neutral-50 dark:border-neutral-600 dark:bg-neutral-700 dark:text-neutral-100 dark:hover:bg-neutral-600"
                    >
                      <Play className="h-2.5 w-2.5 fill-current" />
                      Start New
                    </button>
                  </div>
                ) : (
                  <span className="hidden text-xs text-neutral-400 sm:inline dark:text-neutral-500">
                    Ready — pick a project to start tracking
                  </span>
                )}
              </div>

              {/* Right Controls */}
              <div className="flex items-center gap-2">
                <div className="flex items-center rounded-lg border border-neutral-200 bg-neutral-50 p-0.5 dark:border-neutral-700 dark:bg-neutral-800">
                  <button
                    type="button"
                    onClick={undo}
                    disabled={!canUndo}
                    title="Undo (Ctrl+Z)"
                    className="rounded-md p-1.5 text-neutral-600 transition hover:bg-white disabled:opacity-30 dark:text-neutral-300 dark:hover:bg-neutral-700"
                  >
                    <Undo2 className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={redo}
                    disabled={!canRedo}
                    title="Redo (Ctrl+Shift+Z)"
                    className="rounded-md p-1.5 text-neutral-600 transition hover:bg-white disabled:opacity-30 dark:text-neutral-300 dark:hover:bg-neutral-700"
                  >
                    <Redo2 className="h-4 w-4" />
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => setProjectsOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-200 bg-white px-3 py-2 text-xs font-medium text-neutral-800 transition hover:bg-neutral-50 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-100 dark:hover:bg-neutral-700"
                >
                  <FolderKanban className="h-4 w-4 text-neutral-600 dark:text-neutral-300" />
                  Projects &amp; Codes
                </button>

                <button
                  type="button"
                  onClick={() => setSettingsOpen(true)}
                  title="Preferences & Backups"
                  aria-label="Preferences and Backups"
                  className="rounded-lg border border-neutral-200 bg-white p-2 text-neutral-600 transition hover:bg-neutral-50 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-300 dark:hover:bg-neutral-700"
                >
                  <Settings className="h-4 w-4" />
                </button>

                <button
                  type="button"
                  onClick={() =>
                    updateSettings({ theme: data.settings.theme === 'dark' ? 'light' : 'dark' })
                  }
                  title="Toggle light/dark theme"
                  aria-label="Toggle theme"
                  className="rounded-lg border border-neutral-200 bg-white p-2 text-neutral-600 transition hover:bg-neutral-50 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-300 dark:hover:bg-neutral-700"
                >
                  {data.settings.theme === 'dark' ? (
                    <Sun className="h-4 w-4" />
                  ) : (
                    <Moon className="h-4 w-4" />
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => setHelpOpen(true)}
                  title="Shortcuts & Tips"
                  aria-label="Help and shortcuts"
                  className="rounded-lg border border-neutral-200 bg-white p-2 text-neutral-600 transition hover:bg-neutral-50 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-300 dark:hover:bg-neutral-700"
                >
                  <HelpCircle className="h-4 w-4" />
                </button>
              </div>
            </div>
          </header>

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

          <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,1.85fr)_minmax(360px,1fr)]">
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
        <div className="fixed bottom-4 left-1/2 z-50 -translate-x-1/2 rounded-full bg-neutral-900 px-4 py-2 text-xs font-medium text-white shadow-lg dark:bg-neutral-100 dark:text-neutral-900">
          {toast}
        </div>
      )}
    </div>
  );
}

export default App;

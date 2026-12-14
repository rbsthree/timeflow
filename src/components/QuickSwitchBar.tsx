import { useEffect, useMemo, useRef, useState } from 'react';
import { Play, Plus, Search, Sparkles } from 'lucide-react';
import type { Project, TimeEntry } from '../domain/types';

interface QuickSwitchBarProps {
  projects: Project[];
  runningEntry: TimeEntry | null;
  onSwitchTask: (projectId: string, taskCodeId: string | null) => void;
  onStopRunning: () => void;
  onOpenProjects: () => void;
  onLoadSample: () => void;
  quickInputRef: React.RefObject<HTMLInputElement | null>;
}

export function QuickSwitchBar({
  projects,
  runningEntry,
  onSwitchTask,
  onStopRunning,
  onOpenProjects,
  onLoadSample,
  quickInputRef,
}: QuickSwitchBarProps) {
  const activeProjects = useMemo(() => projects.filter((p) => !p.archived), [projects]);
  const pinnedProjects = useMemo(() => activeProjects.filter((p) => p.pinned), [activeProjects]);

  const [selectedProjectId, setSelectedProjectId] = useState<string>('');
  const [selectedTaskCodeId, setSelectedTaskCodeId] = useState<string>('');
  const [searchQuery, setSearchQuery] = useState('');
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!selectedProjectId && activeProjects.length > 0) {
      const first = pinnedProjects[0] ?? activeProjects[0];
      setSelectedProjectId(first.id);
      const defaultTc =
        first.taskCodes.find((t) => !t.archived && t.pinned) ??
        first.taskCodes.find((t) => !t.archived);
      setSelectedTaskCodeId(defaultTc?.id ?? '');
    } else if (selectedProjectId && !activeProjects.some((p) => p.id === selectedProjectId)) {
      const fallback = activeProjects[0];
      setSelectedProjectId(fallback?.id ?? '');
      setSelectedTaskCodeId(fallback?.taskCodes.find((t) => !t.archived)?.id ?? '');
    }
  }, [activeProjects, pinnedProjects, selectedProjectId]);

  useEffect(() => {
    function handleOutside(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setDropdownOpen(false);
      }
    }
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  const currentProject = activeProjects.find((p) => p.id === selectedProjectId);
  const currentProjectCodes = useMemo(
    () => (currentProject ? currentProject.taskCodes.filter((tc) => !tc.archived) : []),
    [currentProject],
  );

  const quickOptions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const items: Array<{
      key: string;
      project: Project;
      taskCodeId: string | null;
      code: string;
      label: string;
    }> = [];
    for (const p of activeProjects) {
      const codes = p.taskCodes.filter((tc) => !tc.archived);
      if (codes.length === 0) {
        items.push({ key: p.id, project: p, taskCodeId: null, code: '', label: '' });
      } else {
        items.push({ key: `${p.id}::none`, project: p, taskCodeId: null, code: '', label: '' });
        for (const tc of codes) {
          items.push({
            key: `${p.id}::${tc.id}`,
            project: p,
            taskCodeId: tc.id,
            code: tc.code,
            label: tc.label,
          });
        }
      }
    }
    if (!q) return items.slice(0, 14);
    return items
      .filter((item) => {
        const hay = `${item.project.name} ${item.code} ${item.label}`.toLowerCase();
        return hay.includes(q);
      })
      .slice(0, 14);
  }, [activeProjects, searchQuery]);

  if (activeProjects.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-slate-300 bg-white px-5 py-4 dark:border-slate-700 dark:bg-slate-900/60">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-sm font-medium text-slate-800 dark:text-slate-100">
              Add your projects and task codes to start tracking in one click
            </p>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Each project keeps its own list of task codes (CCNs) and consolidates repeated blocks automatically.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onLoadSample}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              <Sparkles className="h-3.5 w-3.5 text-indigo-500" />
              Try Sample Day
            </button>
            <button
              type="button"
              onClick={onOpenProjects}
              className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-1.5 text-xs font-medium text-white shadow-xs transition hover:bg-indigo-700"
            >
              <Plus className="h-3.5 w-3.5" />
              Create Project
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="rounded-xl border border-slate-200/90 bg-white p-3.5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
      <div className="flex flex-wrap items-center gap-2">
        {/* Pinned Favorite Quick-Switch Buttons */}
        {pinnedProjects.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5">
            {pinnedProjects.map((project) => {
              const defaultTc =
                project.taskCodes.find((t) => !t.archived && t.pinned) ??
                project.taskCodes.find((t) => !t.archived) ??
                null;
              const isRunningThis = runningEntry?.projectId === project.id;
              return (
                <button
                  key={project.id}
                  type="button"
                  onClick={() => {
                    if (isRunningThis) {
                      onStopRunning();
                    } else {
                      onSwitchTask(project.id, defaultTc?.id ?? null);
                    }
                  }}
                  title={
                    isRunningThis
                      ? `Click to stop ${project.name}`
                      : `Switch to ${project.name}${defaultTc ? ` (${defaultTc.code})` : ''}`
                  }
                  className={`group inline-flex items-center gap-2 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition ${
                    isRunningThis
                      ? 'border-emerald-500/60 bg-emerald-50 text-emerald-900 shadow-xs dark:border-emerald-500/40 dark:bg-emerald-950/50 dark:text-emerald-200'
                      : 'border-slate-200 bg-slate-50/70 text-slate-700 hover:border-slate-300 hover:bg-slate-100 dark:border-slate-700/80 dark:bg-slate-800/70 dark:text-slate-200 dark:hover:border-slate-600 dark:hover:bg-slate-800'
                  }`}
                >
                  <span
                    className={`h-2 w-2 rounded-full ${isRunningThis ? 'animate-pulse' : ''}`}
                    style={{ backgroundColor: isRunningThis ? '#10b981' : project.color }}
                  />
                  <span>{project.name}</span>
                  {defaultTc && (
                    <span className="rounded bg-white/80 px-1.5 py-0.5 text-[10px] font-normal text-slate-500 dark:bg-slate-900/70 dark:text-slate-400">
                      {defaultTc.code}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        )}

        {pinnedProjects.length > 0 && (
          <div className="hidden h-5 w-px bg-slate-200 sm:block dark:bg-slate-700" />
        )}

        {/* Quick Search / Start Form */}
        <div className="flex flex-1 flex-wrap items-center gap-1.5" ref={containerRef}>
          <div className="relative min-w-[170px] flex-1">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              ref={quickInputRef}
              type="text"
              value={searchQuery}
              onFocus={() => setDropdownOpen(true)}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setDropdownOpen(true);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && dropdownOpen && quickOptions.length > 0) {
                  e.preventDefault();
                  const first = quickOptions[0];
                  onSwitchTask(first.project.id, first.taskCodeId);
                  setSearchQuery('');
                  setDropdownOpen(false);
                } else if (e.key === 'Escape') {
                  setDropdownOpen(false);
                  (e.target as HTMLInputElement).blur();
                }
              }}
              placeholder="Quick switch project or code... (Ctrl+K)"
              className="w-full rounded-lg border border-slate-200 bg-slate-50/60 py-1.5 pl-8 pr-3 text-xs text-slate-800 placeholder-slate-400 outline-none transition focus:border-indigo-400 focus:bg-white focus:ring-2 focus:ring-indigo-500/15 dark:border-slate-700 dark:bg-slate-800/70 dark:text-slate-100 dark:placeholder-slate-500 dark:focus:border-indigo-500 dark:focus:bg-slate-900"
            />
            {dropdownOpen && quickOptions.length > 0 && (
              <div className="absolute left-0 right-0 top-full z-30 mt-1 max-h-64 overflow-y-auto rounded-xl border border-slate-200 bg-white p-1 shadow-lg dark:border-slate-700 dark:bg-slate-900">
                {quickOptions.map((item) => (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => {
                      onSwitchTask(item.project.id, item.taskCodeId);
                      setSearchQuery('');
                      setDropdownOpen(false);
                    }}
                    className="flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-xs transition hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    <span className="flex items-center gap-2 font-medium text-slate-800 dark:text-slate-100">
                      <span
                        className="h-2 w-2 rounded-full"
                        style={{ backgroundColor: item.project.color }}
                      />
                      {item.project.name}
                      {item.code && (
                        <span className="font-normal text-slate-500 dark:text-slate-400">
                          · {item.code}
                          {item.label ? ` — ${item.label}` : ''}
                        </span>
                      )}
                    </span>
                    <span className="text-[10px] text-slate-400">Start</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Direct Project + Task Code Start Selector */}
          <div className="flex items-center gap-1.5">
            <select
              aria-label="Select project to start"
              value={selectedProjectId}
              onChange={(e) => {
                const pid = e.target.value;
                setSelectedProjectId(pid);
                const proj = activeProjects.find((p) => p.id === pid);
                const defTc =
                  proj?.taskCodes.find((t) => !t.archived && t.pinned) ??
                  proj?.taskCodes.find((t) => !t.archived);
                setSelectedTaskCodeId(defTc?.id ?? '');
              }}
              className="max-w-[140px] rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs text-slate-700 outline-none focus:border-indigo-400 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              {activeProjects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>

            <select
              aria-label="Select task code to start"
              value={selectedTaskCodeId}
              onChange={(e) => setSelectedTaskCodeId(e.target.value)}
              className="max-w-[160px] rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs text-slate-700 outline-none focus:border-indigo-400 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              <option value="">No task code</option>
              {currentProjectCodes.map((tc) => (
                <option key={tc.id} value={tc.id}>
                  {tc.code}
                  {tc.label ? ` — ${tc.label}` : ''}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => {
                if (!selectedProjectId) return;
                onSwitchTask(selectedProjectId, selectedTaskCodeId || null);
              }}
              className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white shadow-xs transition hover:bg-indigo-700"
            >
              <Play className="h-3 w-3 fill-current" />
              Start
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

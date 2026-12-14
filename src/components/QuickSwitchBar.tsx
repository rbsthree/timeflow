import { useEffect, useMemo, useRef, useState } from 'react';
import { Play, Plus, Search, Sparkles } from 'lucide-react';
import type { Project, TimeEntry } from '../domain/types';
import { SearchableCombobox, type ComboboxOption } from './SearchableCombobox';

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

  const projectOptions: ComboboxOption[] = useMemo(
    () =>
      activeProjects.map((p) => ({
        value: p.id,
        label: p.name,
        colorDot: p.color,
      })),
    [activeProjects],
  );

  const taskCodeOptions: ComboboxOption[] = useMemo(
    () =>
      currentProjectCodes.map((tc) => ({
        value: tc.id,
        label: tc.code,
        sublabel: tc.label || undefined,
      })),
    [currentProjectCodes],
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
      <div className="rounded-xl border border-dashed border-neutral-300 bg-white px-6 py-5 dark:border-neutral-700 dark:bg-neutral-900">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-sm font-medium text-neutral-800 dark:text-neutral-100">
              Add your projects and task codes to start tracking in one click
            </p>
            <p className="mt-1 text-xs text-neutral-500 dark:text-neutral-400">
              Each project keeps its own list of task codes (CCNs) and consolidates repeated blocks automatically.
            </p>
          </div>
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onLoadSample}
              className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-200 bg-neutral-50 px-3.5 py-2 text-xs font-medium text-neutral-700 transition hover:bg-neutral-100 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-200 dark:hover:bg-neutral-700"
            >
              <Sparkles className="h-3.5 w-3.5 text-neutral-500 dark:text-neutral-300" />
              Try Sample Day
            </button>
            <button
              type="button"
              onClick={onOpenProjects}
              className="inline-flex items-center gap-1.5 rounded-lg bg-neutral-900 px-4 py-2 text-xs font-medium text-white shadow-xs transition hover:bg-neutral-800 dark:bg-neutral-100 dark:text-neutral-900 dark:hover:bg-white"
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
    <div className="rounded-xl border border-neutral-200 bg-white p-4 shadow-xs dark:border-neutral-800 dark:bg-neutral-900">
      <div className="flex flex-wrap items-center gap-2.5">
        {/* Pinned Favorite Quick-Switch Buttons */}
        {pinnedProjects.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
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
                  className={`inline-flex items-center gap-2 rounded-lg border px-3 py-2 text-[13px] font-medium transition ${
                    isRunningThis
                      ? 'border-emerald-500/60 bg-emerald-50 text-emerald-900 shadow-xs dark:border-emerald-500/40 dark:bg-emerald-950/50 dark:text-emerald-200'
                      : 'border-neutral-200 bg-neutral-50 text-neutral-800 hover:border-neutral-300 hover:bg-neutral-100 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-200 dark:hover:border-neutral-600 dark:hover:bg-neutral-700/80'
                  }`}
                >
                  <span
                    className={`h-2.5 w-2.5 rounded-full ${isRunningThis ? 'animate-pulse' : ''}`}
                    style={{ backgroundColor: isRunningThis ? '#10b981' : project.color }}
                  />
                  <span>{project.name}</span>
                  {defaultTc && (
                    <span className="rounded bg-white px-1.5 py-0.5 text-[11px] font-normal text-neutral-500 dark:bg-neutral-900 dark:text-neutral-400">
                      {defaultTc.code}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        )}

        {pinnedProjects.length > 0 && (
          <div className="hidden h-6 w-px bg-neutral-200 sm:block dark:bg-neutral-700" />
        )}

        {/* Quick Search / Start Form */}
        <div className="flex flex-1 flex-wrap items-center gap-2" ref={containerRef}>
          <div className="relative min-w-[200px] flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-400" />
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
              className="w-full rounded-lg border border-neutral-200 bg-neutral-50 py-2 pl-9 pr-3 text-[13px] text-neutral-900 placeholder-neutral-400 outline-none transition focus:border-neutral-400 focus:bg-white dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-100 dark:placeholder-neutral-500 dark:focus:border-neutral-500 dark:focus:bg-neutral-900"
            />
            {dropdownOpen && quickOptions.length > 0 && (
              <div className="absolute left-0 right-0 top-full z-30 mt-1.5 max-h-64 overflow-y-auto rounded-xl border border-neutral-200 bg-white p-1.5 shadow-lg dark:border-neutral-700 dark:bg-neutral-900">
                {quickOptions.map((item) => (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => {
                      onSwitchTask(item.project.id, item.taskCodeId);
                      setSearchQuery('');
                      setDropdownOpen(false);
                    }}
                    className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-[13px] transition hover:bg-neutral-100 dark:hover:bg-neutral-800"
                  >
                    <span className="flex items-center gap-2 font-medium text-neutral-800 dark:text-neutral-100">
                      <span
                        className="h-2.5 w-2.5 rounded-full"
                        style={{ backgroundColor: item.project.color }}
                      />
                      {item.project.name}
                      {item.code && (
                        <span className="font-normal text-neutral-500 dark:text-neutral-400">
                          · {item.code}
                          {item.label ? ` — ${item.label}` : ''}
                        </span>
                      )}
                    </span>
                    <span className="text-[11px] text-neutral-400">Start</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Direct Project + Task Code Start Selector */}
          <div className="flex items-center gap-2">
            <div className="w-[155px]">
              <SearchableCombobox
                ariaLabel="Select project to start"
                value={selectedProjectId}
                options={projectOptions}
                searchPlaceholder="Filter projects…"
                onChange={(pid) => {
                  setSelectedProjectId(pid);
                  const proj = activeProjects.find((p) => p.id === pid);
                  const defTc =
                    proj?.taskCodes.find((t) => !t.archived && t.pinned) ??
                    proj?.taskCodes.find((t) => !t.archived);
                  setSelectedTaskCodeId(defTc?.id ?? '');
                }}
                className="border-neutral-200 bg-white px-2.5 py-2 dark:border-neutral-700 dark:bg-neutral-800"
              />
            </div>

            <div className="w-[175px]">
              <SearchableCombobox
                ariaLabel="Select task code to start"
                value={selectedTaskCodeId}
                options={taskCodeOptions}
                allowEmptyOption={{ value: '', label: 'No task code' }}
                searchPlaceholder="Filter codes…"
                onChange={setSelectedTaskCodeId}
                className="border-neutral-200 bg-white px-2.5 py-2 dark:border-neutral-700 dark:bg-neutral-800"
              />
            </div>

            <button
              type="button"
              onClick={() => {
                if (!selectedProjectId) return;
                onSwitchTask(selectedProjectId, selectedTaskCodeId || null);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg bg-neutral-900 px-3.5 py-2 text-[13px] font-medium text-white shadow-xs transition hover:bg-neutral-800 dark:bg-neutral-100 dark:text-neutral-900 dark:hover:bg-white"
            >
              <Play className="h-3.5 w-3.5 fill-current" />
              Start
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

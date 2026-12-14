import { useEffect, useMemo, useRef, useState } from 'react';
import { Plus, Search, Sparkles } from 'lucide-react';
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

  const [searchQuery, setSearchQuery] = useState('');
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleOutside(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setDropdownOpen(false);
      }
    }
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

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
      items.push({ key: p.id, project: p, taskCodeId: null, code: '', label: '' });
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
              Create your first project to start tracking
            </p>
            <p className="mt-1 text-xs text-neutral-500 dark:text-neutral-400">
              Click a project anytime to start its timer and automatically wrap up the previous one.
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
    <div className="rounded-xl border border-neutral-200 bg-white px-4 py-3 shadow-xs dark:border-neutral-800 dark:bg-neutral-900">
      <div className="flex flex-wrap items-center justify-between gap-3">
        {/* Clean Pinned Project Pills */}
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
                    ? `Stop ${project.name}`
                    : `Start ${project.name}${defaultTc ? ` (${defaultTc.code})` : ''}`
                }
                className={`inline-flex items-center gap-2 rounded-lg border px-3.5 py-2 text-[13px] font-medium transition ${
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
              </button>
            );
          })}
        </div>

        {/* Single Calm Quick-Search Input */}
        <div className="relative w-full sm:w-64" ref={containerRef}>
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-neutral-400" />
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
            placeholder="Switch project or code… (Ctrl+K)"
            className="w-full rounded-lg border border-neutral-200 bg-neutral-50 py-1.5 pl-8 pr-3 text-[13px] text-neutral-900 placeholder-neutral-400 outline-none transition focus:border-neutral-400 focus:bg-white dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-100 dark:placeholder-neutral-500 dark:focus:border-neutral-500 dark:focus:bg-neutral-900"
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
                  <span className="flex min-w-0 items-center gap-2 font-medium text-neutral-800 dark:text-neutral-100">
                    <span
                      className="h-2.5 w-2.5 shrink-0 rounded-full"
                      style={{ backgroundColor: item.project.color }}
                    />
                    <span className="truncate">{item.project.name}</span>
                    {item.code && (
                      <span className="truncate font-normal text-neutral-500 dark:text-neutral-400">
                        · {item.code}
                        {item.label ? ` — ${item.label}` : ''}
                      </span>
                    )}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

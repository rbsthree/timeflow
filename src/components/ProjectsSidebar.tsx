import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronDown,
  Clock,
  HelpCircle,
  Moon,
  PanelLeftClose,
  Play,
  Plus,
  Search,
  Settings,
  Sparkles,
  Square,
  Sun,
  Trash2,
} from 'lucide-react';
import type { Project, TaskCode, ThemeMode, TimeEntry } from '../domain/types';
import { PROJECT_COLORS } from '../store/timeStore';

interface ProjectsSidebarProps {
  collapsed: boolean;
  onCollapse: () => void;
  projects: Project[];
  runningEntry: TimeEntry | null;
  theme: ThemeMode;
  backupOverdue: boolean;
  searchInputRef: React.RefObject<HTMLInputElement | null>;
  onSwitchTask: (projectId: string, taskCodeId: string | null) => void;
  onStopRunning: () => void;
  onAddProject: (input: {
    name: string;
    color?: string;
    pinned?: boolean;
    taskCodes?: Array<{ code: string; label?: string }>;
  }) => void;
  onDeleteProject: (projectId: string) => void;
  onAddTaskCode: (projectId: string, input: { code: string; label?: string }) => void;
  onDeleteTaskCode: (projectId: string, taskCodeId: string) => void;
  onToggleTheme: () => void;
  onOpenSettings: () => void;
  onOpenHelp: () => void;
  onLoadSample: () => void;
}

export function ProjectsSidebar({
  collapsed,
  onCollapse,
  projects,
  runningEntry,
  theme,
  backupOverdue,
  searchInputRef,
  onSwitchTask,
  onStopRunning,
  onAddProject,
  onDeleteProject,
  onAddTaskCode,
  onDeleteTaskCode,
  onToggleTheme,
  onOpenSettings,
  onOpenHelp,
  onLoadSample,
}: ProjectsSidebarProps) {
  const [brandMenuOpen, setBrandMenuOpen] = useState(false);
  const [filter, setFilter] = useState('');
  const [expandedIds, setExpandedIds] = useState<Set<string>>(new Set());
  const [addingProject, setAddingProject] = useState(false);
  const [newProjName, setNewProjName] = useState('');
  const [newProjColor, setNewProjColor] = useState(PROJECT_COLORS[0]);
  const [newProjCode, setNewProjCode] = useState('');

  const [addingCodeForId, setAddingCodeForId] = useState<string | null>(null);
  const [newCodeText, setNewCodeText] = useState('');
  const [newCodeLabel, setNewCodeLabel] = useState('');

  const brandMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!brandMenuOpen) return;
    const onOutside = (e: MouseEvent) => {
      if (brandMenuRef.current && !brandMenuRef.current.contains(e.target as Node)) {
        setBrandMenuOpen(false);
      }
    };
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setBrandMenuOpen(false);
    };
    document.addEventListener('mousedown', onOutside);
    window.addEventListener('keydown', onEsc);
    return () => {
      document.removeEventListener('mousedown', onOutside);
      window.removeEventListener('keydown', onEsc);
    };
  }, [brandMenuOpen]);

  const activeProjects = useMemo(() => projects.filter((p) => !p.archived), [projects]);

  const filteredProjects = useMemo(() => {
    const q = filter.trim().toLowerCase();
    if (!q) return activeProjects;
    return activeProjects.filter((p) => {
      if (p.name.toLowerCase().includes(q)) return true;
      return p.taskCodes.some(
        (tc) =>
          !tc.archived &&
          (tc.code.toLowerCase().includes(q) || tc.label.toLowerCase().includes(q)),
      );
    });
  }, [activeProjects, filter]);

  if (collapsed) return null;

  const toggleExpand = (projectId: string) => {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(projectId)) next.delete(projectId);
      else next.add(projectId);
      return next;
    });
  };

  const handleProjectClick = (project: Project) => {
    const activeCodes = project.taskCodes.filter((tc) => !tc.archived);
    if (activeCodes.length > 1) {
      // Multiple task codes: open dropdown/expand instead of guessing which code to start
      toggleExpand(project.id);
      return;
    }
    const isRunningThis = runningEntry?.projectId === project.id;
    if (isRunningThis) {
      onStopRunning();
      return;
    }
    onSwitchTask(project.id, activeCodes[0]?.id ?? null);
  };

  const handleCreateProject = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newProjName.trim()) return;
    onAddProject({
      name: newProjName,
      color: newProjColor,
      pinned: true,
      taskCodes: newProjCode.trim() ? [{ code: newProjCode }] : [],
    });
    setNewProjName('');
    setNewProjCode('');
    setNewProjColor(PROJECT_COLORS[(projects.length + 1) % PROJECT_COLORS.length]);
    setAddingProject(false);
  };

  const handleCreateCode = (projectId: string) => {
    if (!newCodeText.trim()) return;
    onAddTaskCode(projectId, { code: newCodeText, label: newCodeLabel });
    setNewCodeText('');
    setNewCodeLabel('');
    setAddingCodeForId(null);
  };

  return (
    <aside
      aria-label="Projects sidebar"
      className="flex h-full w-72 shrink-0 flex-col border-r border-neutral-200 bg-neutral-50/70 dark:border-neutral-800 dark:bg-neutral-900/60"
    >
      {/* Top-Left TimeFlow Brand Menu + Collapse */}
      <div className="relative flex h-14 items-center justify-between border-b border-neutral-200 px-4 dark:border-neutral-800">
        <div className="relative" ref={brandMenuRef}>
          <button
            type="button"
            onClick={() => setBrandMenuOpen((o) => !o)}
            aria-haspopup="menu"
            aria-expanded={brandMenuOpen}
            className="flex items-center gap-2.5 rounded-lg px-2 py-1.5 text-left transition hover:bg-neutral-200/60 dark:hover:bg-neutral-800"
          >
            <div className="relative flex h-7 w-7 items-center justify-center rounded-lg bg-neutral-900 text-white dark:bg-neutral-100 dark:text-neutral-900">
              <Clock className="h-4 w-4" />
              {backupOverdue && (
                <span className="absolute -right-0.5 -top-0.5 h-2 w-2 rounded-full bg-amber-500 ring-2 ring-white dark:ring-neutral-900" />
              )}
            </div>
            <span className="text-[15px] font-semibold tracking-tight text-neutral-900 dark:text-white">
              TimeFlow
            </span>
            <ChevronDown className="h-3.5 w-3.5 text-neutral-400" />
          </button>

          {brandMenuOpen && (
            <div
              role="menu"
              className="absolute left-0 top-full z-50 mt-1.5 w-56 rounded-xl border border-neutral-200 bg-white p-1.5 shadow-xl dark:border-neutral-700 dark:bg-neutral-900"
            >
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  onToggleTheme();
                  setBrandMenuOpen(false);
                }}
                className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-sm text-neutral-700 transition hover:bg-neutral-100 dark:text-neutral-200 dark:hover:bg-neutral-800"
              >
                <span className="flex items-center gap-2.5">
                  {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
                  {theme === 'dark' ? 'Light mode' : 'Dark mode'}
                </span>
                <span className="text-[11px] text-neutral-400">Brightness</span>
              </button>

              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setBrandMenuOpen(false);
                  onOpenSettings();
                }}
                className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-sm text-neutral-700 transition hover:bg-neutral-100 dark:text-neutral-200 dark:hover:bg-neutral-800"
              >
                <span className="flex items-center gap-2.5">
                  <Settings className="h-4 w-4" />
                  Settings &amp; Backups
                </span>
                {backupOverdue && (
                  <span className="h-2 w-2 rounded-full bg-amber-500" title="Backup recommended" />
                )}
              </button>

              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setBrandMenuOpen(false);
                  onOpenHelp();
                }}
                className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-sm text-neutral-700 transition hover:bg-neutral-100 dark:text-neutral-200 dark:hover:bg-neutral-800"
              >
                <HelpCircle className="h-4 w-4" />
                Shortcuts &amp; Help
              </button>
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={onCollapse}
          title="Collapse sidebar"
          aria-label="Collapse projects sidebar"
          className="rounded-lg p-1.5 text-neutral-400 transition hover:bg-neutral-200/60 hover:text-neutral-700 dark:hover:bg-neutral-800 dark:hover:text-neutral-200"
        >
          <PanelLeftClose className="h-4 w-4" />
        </button>
      </div>

      {/* Filter Projects / Codes */}
      <div className="px-3 pt-3 pb-2">
        <div className="relative">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-neutral-400" />
          <input
            ref={searchInputRef}
            type="text"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            placeholder="Find project or code… (Ctrl+K)"
            className="w-full rounded-lg border border-neutral-200 bg-white py-1.5 pl-8 pr-2.5 text-xs text-neutral-900 placeholder-neutral-400 outline-none transition focus:border-neutral-400 dark:border-neutral-800 dark:bg-neutral-900 dark:text-neutral-100 dark:placeholder-neutral-500 dark:focus:border-neutral-600"
          />
        </div>
      </div>

      {/* Projects Section Header */}
      <div className="flex items-center justify-between px-4 py-1.5">
        <span className="text-[11px] font-semibold tracking-wider text-neutral-400 uppercase dark:text-neutral-500">
          Projects
        </span>
        <button
          type="button"
          onClick={() => setAddingProject((v) => !v)}
          title="New project"
          className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-xs font-medium text-neutral-500 transition hover:bg-neutral-200/70 hover:text-neutral-900 dark:text-neutral-400 dark:hover:bg-neutral-800 dark:hover:text-neutral-100"
        >
          <Plus className="h-3.5 w-3.5" />
          New
        </button>
      </div>

      {/* Inline New Project Form */}
      {addingProject && (
        <form
          onSubmit={handleCreateProject}
          className="mx-3 mb-2 space-y-2 rounded-xl border border-neutral-200 bg-white p-3 shadow-xs dark:border-neutral-800 dark:bg-neutral-900"
        >
          <input
            type="text"
            autoFocus
            value={newProjName}
            onChange={(e) => setNewProjName(e.target.value)}
            placeholder="Project name"
            className="w-full rounded-md border border-neutral-200 bg-neutral-50 px-2.5 py-1.5 text-xs text-neutral-900 outline-none focus:border-neutral-400 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-100"
          />
          <input
            type="text"
            value={newProjCode}
            onChange={(e) => setNewProjCode(e.target.value)}
            placeholder="Task code / CCN (optional)"
            className="w-full rounded-md border border-neutral-200 bg-neutral-50 px-2.5 py-1.5 text-xs text-neutral-900 outline-none focus:border-neutral-400 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-100"
          />
          <div className="flex items-center justify-between pt-0.5">
            <div className="flex items-center gap-1">
              {PROJECT_COLORS.slice(0, 6).map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setNewProjColor(c)}
                  aria-label={`Color ${c}`}
                  className={`h-3.5 w-3.5 rounded-full ${
                    newProjColor === c ? 'ring-2 ring-neutral-900 ring-offset-1 dark:ring-white' : ''
                  }`}
                  style={{ backgroundColor: c }}
                />
              ))}
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setAddingProject(false)}
                className="rounded px-2 py-1 text-xs text-neutral-500 hover:bg-neutral-100 dark:hover:bg-neutral-800"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={!newProjName.trim()}
                className="rounded-md bg-neutral-900 px-2.5 py-1 text-xs font-medium text-white disabled:opacity-40 dark:bg-neutral-100 dark:text-neutral-900"
              >
                Add
              </button>
            </div>
          </div>
        </form>
      )}

      {/* Project List */}
      <div className="flex-1 space-y-1 overflow-y-auto px-2.5 pb-4">
        {activeProjects.length === 0 ? (
          <div className="mx-1 mt-2 rounded-xl border border-dashed border-neutral-300 bg-white/70 p-4 text-center dark:border-neutral-700 dark:bg-neutral-900/40">
            <p className="text-xs font-medium text-neutral-700 dark:text-neutral-200">
              No projects yet
            </p>
            <p className="mt-1 text-[11px] text-neutral-500 dark:text-neutral-400">
              Add a project above or try a sample day.
            </p>
            <button
              type="button"
              onClick={onLoadSample}
              className="mt-3 inline-flex items-center gap-1.5 rounded-lg border border-neutral-200 bg-white px-3 py-1.5 text-xs font-medium text-neutral-700 transition hover:bg-neutral-100 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-200"
            >
              <Sparkles className="h-3.5 w-3.5" />
              Try Sample Day
            </button>
          </div>
        ) : (
          filteredProjects.map((project) => {
            const activeCodes = project.taskCodes.filter((tc) => !tc.archived);
            const hasMultipleCodes = activeCodes.length > 1;
            const isExpanded =
              expandedIds.has(project.id) || filter.trim().length > 0;
            const isRunningProject = runningEntry?.projectId === project.id;

            return (
              <div key={project.id} className="rounded-lg">
                {/* Project Row */}
                <div
                  className={`group flex items-center gap-1 rounded-lg px-2 py-1.5 transition ${
                    isRunningProject
                      ? 'bg-emerald-500/10 text-emerald-950 dark:bg-emerald-500/15 dark:text-emerald-100'
                      : 'hover:bg-neutral-200/60 dark:hover:bg-neutral-800/70'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => toggleExpand(project.id)}
                    aria-label={`Toggle ${project.name} task codes`}
                    className="rounded p-0.5 text-neutral-400 hover:text-neutral-700 dark:hover:text-neutral-200"
                  >
                    <ChevronDown
                      className={`h-3.5 w-3.5 transition-transform ${
                        isExpanded ? 'rotate-0' : '-rotate-90'
                      }`}
                    />
                  </button>

                  <button
                    type="button"
                    onClick={() => handleProjectClick(project)}
                    title={
                      hasMultipleCodes
                        ? `Choose a task code for ${project.name}`
                        : isRunningProject
                          ? `Stop ${project.name}`
                          : `Start ${project.name}`
                    }
                    className="flex min-w-0 flex-1 items-center gap-2 py-0.5 text-left"
                  >
                    <span
                      className={`h-2.5 w-2.5 shrink-0 rounded-full ${
                        isRunningProject ? 'animate-pulse' : ''
                      }`}
                      style={{
                        backgroundColor: isRunningProject ? '#10b981' : project.color,
                      }}
                    />
                    <span className="truncate text-sm font-medium text-neutral-800 dark:text-neutral-100">
                      {project.name}
                    </span>
                    {!hasMultipleCodes && activeCodes[0] && (
                      <span className="truncate text-[11px] text-neutral-400 dark:text-neutral-500">
                        {activeCodes[0].code}
                      </span>
                    )}
                    {hasMultipleCodes && (
                      <span className="rounded bg-neutral-200/70 px-1.5 py-0.5 text-[10px] font-medium text-neutral-500 dark:bg-neutral-800 dark:text-neutral-400">
                        {activeCodes.length}
                      </span>
                    )}
                  </button>

                  {/* Quiet hover actions: Add Code + Delete Project */}
                  <div className="flex shrink-0 items-center gap-0.5 opacity-0 transition group-hover:opacity-100 group-focus-within:opacity-100">
                    <button
                      type="button"
                      onClick={() => {
                        setExpandedIds((prev) => new Set(prev).add(project.id));
                        setAddingCodeForId(project.id);
                        setNewCodeText('');
                        setNewCodeLabel('');
                      }}
                      title={`Add task code to ${project.name}`}
                      className="rounded p-1 text-neutral-400 hover:bg-neutral-300/50 hover:text-neutral-800 dark:hover:bg-neutral-700 dark:hover:text-white"
                    >
                      <Plus className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteProject(project.id)}
                      title={`Delete ${project.name}`}
                      className="rounded p-1 text-neutral-400 hover:bg-rose-100 hover:text-rose-600 dark:hover:bg-rose-950/60 dark:hover:text-rose-400"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                {/* Expanded Task Codes (Dropdown under Project) */}
                {isExpanded && (
                  <div className="mt-0.5 ml-5 space-y-0.5 border-l border-neutral-200 pl-2.5 dark:border-neutral-800">
                    {activeCodes.map((tc: TaskCode) => {
                      const isRunningCode =
                        runningEntry?.projectId === project.id &&
                        runningEntry?.taskCodeId === tc.id;
                      return (
                        <div
                          key={tc.id}
                          className={`group/tc flex items-center justify-between gap-1 rounded-md px-2 py-1 text-xs transition ${
                            isRunningCode
                              ? 'bg-emerald-500/15 font-medium text-emerald-800 dark:text-emerald-200'
                              : 'text-neutral-600 hover:bg-neutral-200/50 dark:text-neutral-300 dark:hover:bg-neutral-800/70'
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => {
                              if (isRunningCode) onStopRunning();
                              else onSwitchTask(project.id, tc.id);
                            }}
                            className="flex min-w-0 flex-1 items-center gap-2 py-0.5 text-left"
                          >
                            {isRunningCode ? (
                              <Square className="h-2.5 w-2.5 shrink-0 fill-current text-emerald-600 dark:text-emerald-400" />
                            ) : (
                              <Play className="h-2.5 w-2.5 shrink-0 text-neutral-400" />
                            )}
                            <span className="truncate font-medium">{tc.code}</span>
                            {tc.label && (
                              <span className="truncate text-[11px] text-neutral-400 dark:text-neutral-500">
                                — {tc.label}
                              </span>
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteTaskCode(project.id, tc.id)}
                            title={`Delete ${tc.code}`}
                            className="rounded p-0.5 text-neutral-400 opacity-0 transition hover:text-rose-600 group-hover/tc:opacity-100"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        </div>
                      );
                    })}

                    {activeCodes.length === 0 && addingCodeForId !== project.id && (
                      <div className="px-2 py-1 text-[11px] text-neutral-400">
                        No task codes yet
                      </div>
                    )}

                    {addingCodeForId === project.id ? (
                      <div className="space-y-1.5 rounded-lg border border-neutral-200 bg-white p-2 dark:border-neutral-700 dark:bg-neutral-900">
                        <input
                          type="text"
                          autoFocus
                          value={newCodeText}
                          onChange={(e) => setNewCodeText(e.target.value)}
                          placeholder="Code (e.g. ENG-120)"
                          className="w-full rounded border border-neutral-200 bg-neutral-50 px-2 py-1 text-xs text-neutral-900 outline-none dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-100"
                        />
                        <input
                          type="text"
                          value={newCodeLabel}
                          onChange={(e) => setNewCodeLabel(e.target.value)}
                          placeholder="Label (optional)"
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              handleCreateCode(project.id);
                            } else if (e.key === 'Escape') {
                              setAddingCodeForId(null);
                            }
                          }}
                          className="w-full rounded border border-neutral-200 bg-neutral-50 px-2 py-1 text-xs text-neutral-900 outline-none dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-100"
                        />
                        <div className="flex justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => setAddingCodeForId(null)}
                            className="rounded px-2 py-0.5 text-[11px] text-neutral-500 hover:bg-neutral-100 dark:hover:bg-neutral-800"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            disabled={!newCodeText.trim()}
                            onClick={() => handleCreateCode(project.id)}
                            className="rounded bg-neutral-900 px-2 py-0.5 text-[11px] font-medium text-white disabled:opacity-40 dark:bg-neutral-100 dark:text-neutral-900"
                          >
                            Save
                          </button>
                        </div>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          setAddingCodeForId(project.id);
                          setNewCodeText('');
                          setNewCodeLabel('');
                        }}
                        className="flex w-full items-center gap-1 rounded-md px-2 py-1 text-[11px] text-neutral-400 transition hover:bg-neutral-200/50 hover:text-neutral-700 dark:hover:bg-neutral-800 dark:hover:text-neutral-200"
                      >
                        <Plus className="h-3 w-3" />
                        Add task code
                      </button>
                    )}
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </aside>
  );
}

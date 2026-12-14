import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronDown,
  Clock,
  HelpCircle,
  Moon,
  PanelLeftClose,
  Plus,
  Search,
  Settings,
  Square,
  Sun,
  Trash2,
} from 'lucide-react';
import type { Project, TaskCode, ThemeMode, TimeEntry } from '../domain/types';
import { getMutedProjectColor, PROJECT_COLORS } from '../store/timeStore';

interface ProjectsSidebarProps {
  collapsed: boolean;
  onCollapse: () => void;
  projects: Project[];
  runningEntry: TimeEntry | null;
  theme: ThemeMode;
  searchInputRef: React.RefObject<HTMLInputElement | null>;
  addingProjectOpen: boolean;
  onSetAddingProjectOpen: (open: boolean) => void;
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
}

export function ProjectsSidebar({
  collapsed,
  onCollapse,
  projects,
  runningEntry,
  theme,
  searchInputRef,
  addingProjectOpen,
  onSetAddingProjectOpen,
  onSwitchTask,
  onStopRunning,
  onAddProject,
  onDeleteProject,
  onAddTaskCode,
  onDeleteTaskCode,
  onToggleTheme,
  onOpenSettings,
  onOpenHelp,
}: ProjectsSidebarProps) {
  const [brandMenuOpen, setBrandMenuOpen] = useState(false);
  const [filter, setFilter] = useState('');
  const [expandedIds, setExpandedIds] = useState<Set<string>>(new Set());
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
    onSetAddingProjectOpen(false);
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
      className="flex h-full w-80 shrink-0 flex-col border-r border-black/[0.07] bg-[#f5f5f7] xl:w-[340px] dark:border-white/[0.07] dark:bg-[#131316]"
    >
      {/* Top-Left TimeFlow Brand Menu + Collapse (no yellow warning icon) */}
      <div className="relative flex h-14 items-center justify-between px-4">
        <div className="relative" ref={brandMenuRef}>
          <button
            type="button"
            onClick={() => setBrandMenuOpen((o) => !o)}
            aria-haspopup="menu"
            aria-expanded={brandMenuOpen}
            className="flex items-center gap-2.5 rounded-lg px-2 py-1.5 text-left transition hover:bg-black/[0.05] dark:hover:bg-white/[0.06]"
          >
            <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-neutral-900 text-white dark:bg-neutral-100 dark:text-neutral-900">
              <Clock className="h-4 w-4" />
            </div>
            <span className="text-[15px] font-semibold tracking-tight text-neutral-900 dark:text-neutral-100">
              TimeFlow
            </span>
            <ChevronDown className="h-3.5 w-3.5 text-neutral-400" />
          </button>

          {brandMenuOpen && (
            <div
              role="menu"
              className="absolute left-0 top-full z-50 mt-1.5 w-60 rounded-xl border border-black/[0.08] bg-white p-1.5 shadow-2xl dark:border-white/[0.09] dark:bg-[#1f1f24]"
            >
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  onToggleTheme();
                  setBrandMenuOpen(false);
                }}
                className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-sm text-neutral-700 transition hover:bg-black/[0.04] dark:text-neutral-200 dark:hover:bg-white/[0.06]"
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
                className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-sm text-neutral-700 transition hover:bg-black/[0.04] dark:text-neutral-200 dark:hover:bg-white/[0.06]"
              >
                <Settings className="h-4 w-4" />
                Settings &amp; Backups
              </button>

              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setBrandMenuOpen(false);
                  onOpenHelp();
                }}
                className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-sm text-neutral-700 transition hover:bg-black/[0.04] dark:text-neutral-200 dark:hover:bg-white/[0.06]"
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
          className="rounded-lg p-1.5 text-neutral-400 transition hover:bg-black/[0.05] hover:text-neutral-700 dark:hover:bg-white/[0.06] dark:hover:text-neutral-200"
        >
          <PanelLeftClose className="h-4 w-4" />
        </button>
      </div>

      {/* Subtle Filter Input */}
      <div className="px-4 pt-1 pb-3">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-neutral-400 dark:text-neutral-500" />
          <input
            ref={searchInputRef}
            type="text"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            placeholder="Filter activities… (Ctrl+K)"
            className="w-full rounded-lg bg-black/[0.04] py-2 pl-8.5 pr-3 text-[13px] text-neutral-900 placeholder-neutral-400 outline-none transition focus:bg-white focus:ring-1 focus:ring-black/15 dark:bg-white/[0.04] dark:text-neutral-100 dark:placeholder-neutral-500 dark:focus:bg-[#1b1b1f] dark:focus:ring-white/15"
          />
        </div>
      </div>

      {/* Activities / Projects Header */}
      <div className="flex items-center justify-between px-5 py-1.5">
        <span className="text-[11px] font-semibold tracking-wider text-neutral-400 uppercase dark:text-neutral-500">
          Projects
        </span>
        <button
          type="button"
          onClick={() => onSetAddingProjectOpen(!addingProjectOpen)}
          title="New project"
          className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-neutral-500 transition hover:bg-black/[0.05] hover:text-neutral-900 dark:text-neutral-400 dark:hover:bg-white/[0.06] dark:hover:text-neutral-100"
        >
          <Plus className="h-3.5 w-3.5" />
          New
        </button>
      </div>

      {/* Clean Inline New Project Form */}
      {addingProjectOpen && (
        <form
          onSubmit={handleCreateProject}
          className="mx-4 mb-3 space-y-2.5 rounded-xl bg-white p-3.5 shadow-sm ring-1 ring-black/[0.07] dark:bg-[#1c1c21] dark:ring-white/[0.08]"
        >
          <input
            type="text"
            autoFocus
            value={newProjName}
            onChange={(e) => setNewProjName(e.target.value)}
            placeholder="Project name"
            className="w-full rounded-lg bg-black/[0.035] px-3 py-2 text-[13px] text-neutral-900 placeholder-neutral-400 outline-none focus:ring-1 focus:ring-black/15 dark:bg-white/[0.05] dark:text-neutral-100 dark:placeholder-neutral-500 dark:focus:ring-white/15"
          />
          <input
            type="text"
            value={newProjCode}
            onChange={(e) => setNewProjCode(e.target.value)}
            placeholder="Task code / CCN (optional)"
            className="w-full rounded-lg bg-black/[0.035] px-3 py-2 text-[13px] text-neutral-900 placeholder-neutral-400 outline-none focus:ring-1 focus:ring-black/15 dark:bg-white/[0.05] dark:text-neutral-100 dark:placeholder-neutral-500 dark:focus:ring-white/15"
          />
          <div className="flex items-center justify-between pt-0.5">
            <div className="flex items-center gap-1.5">
              {PROJECT_COLORS.slice(0, 6).map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setNewProjColor(c)}
                  aria-label={`Color ${c}`}
                  className={`h-3.5 w-3.5 rounded-full transition ${
                    newProjColor === c
                      ? 'ring-2 ring-neutral-800 ring-offset-2 ring-offset-white dark:ring-neutral-200 dark:ring-offset-[#1c1c21]'
                      : 'opacity-70 hover:opacity-100'
                  }`}
                  style={{ backgroundColor: c }}
                />
              ))}
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => onSetAddingProjectOpen(false)}
                className="rounded-md px-2.5 py-1 text-xs text-neutral-500 hover:bg-black/[0.05] dark:text-neutral-400 dark:hover:bg-white/[0.06]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={!newProjName.trim()}
                className="rounded-md bg-neutral-900 px-3 py-1 text-xs font-medium text-white transition hover:bg-neutral-800 disabled:opacity-40 dark:bg-neutral-100 dark:text-neutral-900 dark:hover:bg-white"
              >
                Add
              </button>
            </div>
          </div>
        </form>
      )}

      {/* Activity List (no tree lines or file-explorer chevrons) */}
      <div className="flex-1 space-y-1 overflow-y-auto px-3 pb-6">
        {activeProjects.length === 0 ? (
          <div className="px-2 py-4 text-xs text-neutral-400 dark:text-neutral-500">
            No projects yet.
          </div>
        ) : (
          filteredProjects.map((project) => {
            const activeCodes = project.taskCodes.filter((tc) => !tc.archived);
            const hasMultipleCodes = activeCodes.length > 1;
            const isExpanded =
              expandedIds.has(project.id) ||
              addingCodeForId === project.id ||
              filter.trim().length > 0;
            const isRunningProject = runningEntry?.projectId === project.id;
            const mutedColor = getMutedProjectColor(project.color);

            return (
              <div key={project.id} className="space-y-0.5">
                {/* Interactive Activity Row */}
                <div
                  className={`group flex items-center gap-2 rounded-lg px-3 py-2 transition ${
                    isRunningProject
                      ? 'bg-white shadow-xs ring-1 ring-black/[0.06] dark:bg-[#1e1e24] dark:ring-white/[0.08]'
                      : isExpanded && hasMultipleCodes
                        ? 'bg-black/[0.035] dark:bg-white/[0.04]'
                        : 'hover:bg-black/[0.04] dark:hover:bg-white/[0.045]'
                  }`}
                >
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
                    className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
                  >
                    <span
                      className={`h-2.5 w-2.5 shrink-0 rounded-full ${
                        isRunningProject ? 'ring-2 ring-emerald-500/40 ring-offset-1 ring-offset-white dark:ring-offset-[#1e1e24]' : ''
                      }`}
                      style={{ backgroundColor: mutedColor }}
                    />
                    <span className="truncate text-[14px] font-medium text-neutral-900 dark:text-neutral-100">
                      {project.name}
                    </span>
                    {!hasMultipleCodes && activeCodes[0] && (
                      <span className="truncate text-xs text-neutral-400 dark:text-neutral-500">
                        {activeCodes[0].code}
                      </span>
                    )}
                    {hasMultipleCodes && (
                      <span className="text-[11px] text-neutral-400 dark:text-neutral-500">
                        {activeCodes.length} codes
                      </span>
                    )}
                  </button>

                  {isRunningProject && !hasMultipleCodes && (
                    <span className="h-1.5 w-1.5 shrink-0 animate-pulse rounded-full bg-emerald-500" />
                  )}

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
                      className="rounded-md p-1 text-neutral-400 hover:bg-black/[0.06] hover:text-neutral-800 dark:hover:bg-white/[0.08] dark:hover:text-white"
                    >
                      <Plus className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteProject(project.id)}
                      title={`Delete ${project.name}`}
                      className="rounded-md p-1 text-neutral-400 hover:bg-rose-500/10 hover:text-rose-500"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                {/* Softly Inset Task Code Choices (no tree lines or play triangles) */}
                {isExpanded && (activeCodes.length > 0 || addingCodeForId === project.id) && (
                  <div className="space-y-0.5 pl-6 pr-1 pb-1">
                    {activeCodes.map((tc: TaskCode) => {
                      const isRunningCode =
                        runningEntry?.projectId === project.id &&
                        runningEntry?.taskCodeId === tc.id;
                      return (
                        <div
                          key={tc.id}
                          className={`group/tc flex items-center justify-between gap-1.5 rounded-lg px-2.5 py-1.5 text-[13px] transition ${
                            isRunningCode
                              ? 'bg-emerald-500/[0.12] font-medium text-emerald-900 dark:text-emerald-200'
                              : 'text-neutral-600 hover:bg-black/[0.04] dark:text-neutral-300 dark:hover:bg-white/[0.05]'
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => {
                              if (isRunningCode) onStopRunning();
                              else onSwitchTask(project.id, tc.id);
                            }}
                            className="flex min-w-0 flex-1 items-center gap-2 text-left"
                          >
                            {isRunningCode && (
                              <Square className="h-2.5 w-2.5 shrink-0 fill-current text-emerald-500" />
                            )}
                            <span className="truncate font-medium text-neutral-800 dark:text-neutral-200">
                              {tc.code}
                            </span>
                            {tc.label && (
                              <span className="truncate text-xs text-neutral-400 dark:text-neutral-500">
                                {tc.label}
                              </span>
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteTaskCode(project.id, tc.id)}
                            title={`Delete ${tc.code}`}
                            className="rounded-md p-0.5 text-neutral-400 opacity-0 transition hover:text-rose-500 group-hover/tc:opacity-100"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        </div>
                      );
                    })}

                    {addingCodeForId === project.id && (
                      <div className="my-1 space-y-1.5 rounded-lg bg-white p-2.5 shadow-xs ring-1 ring-black/[0.07] dark:bg-[#1c1c21] dark:ring-white/[0.08]">
                        <input
                          type="text"
                          autoFocus
                          value={newCodeText}
                          onChange={(e) => setNewCodeText(e.target.value)}
                          placeholder="Code (e.g. ENG-120)"
                          className="w-full rounded-md bg-black/[0.035] px-2.5 py-1.5 text-xs text-neutral-900 outline-none focus:ring-1 focus:ring-black/15 dark:bg-white/[0.05] dark:text-neutral-100 dark:focus:ring-white/15"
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
                          className="w-full rounded-md bg-black/[0.035] px-2.5 py-1.5 text-xs text-neutral-900 outline-none focus:ring-1 focus:ring-black/15 dark:bg-white/[0.05] dark:text-neutral-100 dark:focus:ring-white/15"
                        />
                        <div className="flex justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => setAddingCodeForId(null)}
                            className="rounded-md px-2 py-1 text-[11px] text-neutral-500 hover:bg-black/[0.04] dark:hover:bg-white/[0.05]"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            disabled={!newCodeText.trim()}
                            onClick={() => handleCreateCode(project.id)}
                            className="rounded-md bg-neutral-900 px-2.5 py-1 text-[11px] font-medium text-white disabled:opacity-40 dark:bg-neutral-100 dark:text-neutral-900"
                          >
                            Save
                          </button>
                        </div>
                      </div>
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

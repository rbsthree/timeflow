import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Check,
  ChevronDown,
  ChevronRight,
  Folder,
  FolderOpen,
  HelpCircle,
  Moon,
  PanelLeftClose,
  Pencil,
  Plus,
  Search,
  Settings,
  Sun,
  Trash2,
} from 'lucide-react';
import type { Project, ProjectGenre, TaskCode, ThemeMode, TimeEntry } from '../domain/types';
import { TimeFlowLogo } from './TimeFlowLogo';

const EXPANDED_STORAGE_KEY = 'timeflow.expandedProjects.v1';
const EXPANDED_GENRES_KEY = 'timeflow.expandedGenres.v1';
const SIDEBAR_WIDTH_KEY = 'timeflow.sidebarWidth.v1';

interface ProjectsSidebarProps {
  collapsed: boolean;
  onCollapse: () => void;
  projects: Project[];
  entries: TimeEntry[];
  runningEntry: TimeEntry | null;
  theme: ThemeMode;
  searchInputRef: React.RefObject<HTMLInputElement | null>;
  manageMode: boolean;
  onSetManageMode: (manage: boolean) => void;
  addingProjectOpen: boolean;
  onSetAddingProjectOpen: (open: boolean) => void;
  onSwitchTask: (projectId: string, taskCodeId: string | null) => void;
  onAddProject: (input: {
    name: string;
    pinned?: boolean;
    taskCodes?: Array<{ code: string; label?: string }>;
  }) => void;
  onUpdateProject: (projectId: string, patch: Partial<Omit<Project, 'id'>>) => void;
  onDeleteProject: (projectId: string) => void;
  onReorderProject: (projectId: string, direction: 'up' | 'down') => void;
  onAddGenre: (projectId: string, input: { name: string }) => void;
  onUpdateGenre: (
    projectId: string,
    genreId: string,
    patch: Partial<Omit<ProjectGenre, 'id'>>,
  ) => void;
  onDeleteGenre: (projectId: string, genreId: string) => void;
  onReorderGenre: (projectId: string, genreId: string, direction: 'up' | 'down') => void;
  onAddTaskCode: (
    projectId: string,
    input: { code: string; label?: string; genreId?: string | null },
  ) => void;
  onUpdateTaskCode: (
    projectId: string,
    taskCodeId: string,
    patch: Partial<Omit<TaskCode, 'id'>>,
  ) => void;
  onDeleteTaskCode: (projectId: string, taskCodeId: string) => void;
  onReorderTaskCode: (projectId: string, taskCodeId: string, direction: 'up' | 'down') => void;
  onToggleTheme: () => void;
  onOpenSettings: () => void;
  onOpenHelp: () => void;
  onShowToast: (msg: string) => void;
}

export function ProjectsSidebar({
  collapsed,
  onCollapse,
  projects,
  entries,
  runningEntry,
  theme,
  searchInputRef,
  manageMode,
  onSetManageMode,
  addingProjectOpen,
  onSetAddingProjectOpen,
  onSwitchTask,
  onAddProject,
  onUpdateProject,
  onDeleteProject,
  onReorderProject,
  onAddGenre,
  onUpdateGenre,
  onDeleteGenre,
  onReorderGenre,
  onAddTaskCode,
  onUpdateTaskCode,
  onDeleteTaskCode,
  onReorderTaskCode,
  onToggleTheme,
  onOpenSettings,
  onOpenHelp,
  onShowToast,
}: ProjectsSidebarProps) {
  const [brandMenuOpen, setBrandMenuOpen] = useState(false);
  const [filter, setFilter] = useState('');
  const [confirmDeleteProjectId, setConfirmDeleteProjectId] = useState<string | null>(null);

  const [expandedIds, setExpandedIds] = useState<Set<string>>(() => {
    try {
      const raw = localStorage.getItem(EXPANDED_STORAGE_KEY);
      if (raw) {
        const arr = JSON.parse(raw) as string[];
        if (Array.isArray(arr)) return new Set(arr);
      }
    } catch {
      // Ignore corrupt state
    }
    return new Set();
  });

  const [expandedGenreIds, setExpandedGenreIds] = useState<Set<string>>(() => {
    try {
      const raw = localStorage.getItem(EXPANDED_GENRES_KEY);
      if (raw) {
        const arr = JSON.parse(raw) as string[];
        if (Array.isArray(arr)) return new Set(arr);
      }
    } catch {
      // Ignore corrupt state
    }
    return new Set();
  });

  const [sidebarWidth, setSidebarWidth] = useState<number>(() => {
    try {
      const raw = localStorage.getItem(SIDEBAR_WIDTH_KEY);
      const n = raw ? Number(raw) : 320;
      return Number.isFinite(n) ? Math.max(260, Math.min(440, n)) : 320;
    } catch {
      return 320;
    }
  });
  const [resizing, setResizing] = useState(false);

  const [newProjName, setNewProjName] = useState('');
  const [newProjCode, setNewProjCode] = useState('');
  const [newProjCodeLabel, setNewProjCodeLabel] = useState('');

  const [addingGenreForProjectId, setAddingGenreForProjectId] = useState<string | null>(null);
  const [newGenreName, setNewGenreName] = useState('');

  const [addingCodeTarget, setAddingCodeTarget] = useState<{
    projectId: string;
    genreId: string | null;
  } | null>(null);
  const [newCodeText, setNewCodeText] = useState('');
  const [newCodeLabel, setNewCodeLabel] = useState('');

  const brandMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    try {
      localStorage.setItem(EXPANDED_STORAGE_KEY, JSON.stringify([...expandedIds]));
    } catch {
      // Ignore storage quota
    }
  }, [expandedIds]);

  useEffect(() => {
    try {
      localStorage.setItem(EXPANDED_GENRES_KEY, JSON.stringify([...expandedGenreIds]));
    } catch {
      // Ignore storage quota
    }
  }, [expandedGenreIds]);

  useEffect(() => {
    try {
      localStorage.setItem(SIDEBAR_WIDTH_KEY, String(sidebarWidth));
    } catch {
      // Ignore storage quota
    }
  }, [sidebarWidth]);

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
      if ((p.genres ?? []).some((g) => !g.archived && g.name.toLowerCase().includes(q))) {
        return true;
      }
      return p.taskCodes.some(
        (tc) =>
          !tc.archived &&
          (tc.code.toLowerCase().includes(q) || tc.label.toLowerCase().includes(q)),
      );
    });
  }, [activeProjects, filter]);

  const entryCountByProject = useMemo(() => {
    const counts = new Map<string, number>();
    for (const e of entries) {
      counts.set(e.projectId, (counts.get(e.projectId) ?? 0) + 1);
    }
    return counts;
  }, [entries]);

  if (collapsed) return null;

  const toggleExpand = (projectId: string) => {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(projectId)) next.delete(projectId);
      else next.add(projectId);
      return next;
    });
  };

  const toggleExpandGenre = (genreId: string) => {
    setExpandedGenreIds((prev) => {
      const next = new Set(prev);
      if (next.has(genreId)) next.delete(genreId);
      else next.add(genreId);
      return next;
    });
  };

  const handleResizeStart = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    const startX = e.clientX;
    const startW = sidebarWidth;
    setResizing(true);
    const onMove = (ev: PointerEvent) => {
      const next = Math.max(260, Math.min(440, Math.round(startW + (ev.clientX - startX))));
      setSidebarWidth(next);
    };
    const onUp = () => {
      setResizing(false);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const handleCreateProject = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newProjName.trim()) return;
    const trimmedName = newProjName.trim();
    onAddProject({
      name: trimmedName,
      pinned: true,
      taskCodes: newProjCode.trim()
        ? [{ code: newProjCode.trim(), label: newProjCodeLabel.trim() }]
        : [],
    });
    setNewProjName('');
    setNewProjCode('');
    setNewProjCodeLabel('');
    onSetAddingProjectOpen(false);
    onShowToast(`Added project "${trimmedName}"`);
  };

  const handleCreateCode = (projectId: string, genreId: string | null) => {
    if (!newCodeText.trim()) return;
    onAddTaskCode(projectId, { code: newCodeText, label: newCodeLabel, genreId });
    setNewCodeText('');
    setNewCodeLabel('');
    setAddingCodeTarget(null);
  };

  const handleCreateGenre = (projectId: string) => {
    if (!newGenreName.trim()) return;
    onAddGenre(projectId, { name: newGenreName });
    setNewGenreName('');
    setAddingGenreForProjectId(null);
  };

  return (
    <aside
      aria-label="Projects sidebar"
      style={{ width: `${sidebarWidth}px` }}
      className={`relative flex h-full shrink-0 flex-col border-r border-black/[0.06] bg-[#f7f7f8] dark:border-white/[0.06] dark:bg-[#141417] ${
        resizing ? 'select-none' : ''
      }`}
    >
      {/* Top-Left TimeFlow Brand Menu + Collapse (aligned h-14 border-b with main header) */}
      <div className="relative flex h-14 shrink-0 items-center justify-between border-b border-black/[0.06] px-4 dark:border-white/[0.06]">
        <div className="relative" ref={brandMenuRef}>
          <button
            type="button"
            onClick={() => setBrandMenuOpen((o) => !o)}
            aria-haspopup="menu"
            aria-expanded={brandMenuOpen}
            className="flex items-center gap-2.5 rounded-lg px-2 py-1.5 text-left transition hover:bg-black/[0.05] dark:hover:bg-white/[0.06]"
          >
            <TimeFlowLogo className="h-7 w-7" />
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
                <span className="text-[11px] text-neutral-400">Appearance</span>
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
                Guide &amp; Shortcuts
              </button>
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={onCollapse}
          title="Hide sidebar"
          aria-label="Hide projects sidebar"
          className="rounded-lg p-1.5 text-neutral-500 transition hover:bg-black/[0.05] hover:text-neutral-900 dark:text-neutral-400 dark:hover:bg-white/[0.06] dark:hover:text-neutral-100"
        >
          <PanelLeftClose className="h-4 w-4" />
        </button>
      </div>

      {/* Mode Header: Normal Tracking vs Manage Projects */}
      <div className="px-4 pt-3 pb-2">
        {manageMode ? (
          <div className="flex items-center justify-between rounded-lg bg-white px-3 py-2 ring-1 ring-black/[0.07] dark:bg-[#1c1c21] dark:ring-white/[0.08]">
            <span className="text-xs font-semibold text-neutral-900 dark:text-neutral-100">
              Managing Projects
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => onSetAddingProjectOpen(!addingProjectOpen)}
                className="inline-flex items-center gap-1 rounded-md bg-black/[0.05] px-2 py-1 text-xs font-medium text-neutral-800 transition hover:bg-black/[0.09] dark:bg-white/[0.08] dark:text-neutral-100 dark:hover:bg-white/[0.14]"
              >
                <Plus className="h-3.5 w-3.5" />
                New
              </button>
              <button
                type="button"
                onClick={() => {
                  onSetManageMode(false);
                  onSetAddingProjectOpen(false);
                  setAddingCodeTarget(null);
                  setAddingGenreForProjectId(null);
                  setConfirmDeleteProjectId(null);
                }}
                className="inline-flex items-center gap-1 rounded-md bg-neutral-900 px-2.5 py-1 text-xs font-medium text-white transition hover:bg-neutral-800 dark:bg-neutral-100 dark:text-neutral-900 dark:hover:bg-white"
              >
                <Check className="h-3 w-3" />
                Done
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-2">
            {activeProjects.length > 0 && (
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-neutral-400 dark:text-neutral-500" />
                <input
                  ref={searchInputRef}
                  type="text"
                  value={filter}
                  onChange={(e) => setFilter(e.target.value)}
                  placeholder="Find project or task…"
                  className="w-full rounded-lg bg-black/[0.04] py-2 pl-8.5 pr-3 text-[13px] text-neutral-900 placeholder-neutral-400 outline-none transition focus:bg-white focus:ring-1 focus:ring-black/15 dark:bg-white/[0.04] dark:text-neutral-100 dark:placeholder-neutral-500 dark:focus:bg-[#1b1b1f] dark:focus:ring-white/15"
                />
              </div>
            )}
            <div className="flex items-center justify-between px-1 pt-1">
              <span className="text-[11px] font-semibold tracking-wider text-neutral-500 uppercase dark:text-neutral-400">
                Projects
              </span>
              {activeProjects.length > 0 && (
                <button
                  type="button"
                  onClick={() => onSetManageMode(true)}
                  className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-xs font-medium text-neutral-500 transition hover:bg-black/[0.05] hover:text-neutral-900 dark:text-neutral-400 dark:hover:bg-white/[0.06] dark:hover:text-neutral-100"
                >
                  <Pencil className="h-3 w-3" />
                  Manage
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Inline New Project Form (Manage Mode or triggered from onboarding) */}
      {addingProjectOpen && (
        <form
          onSubmit={handleCreateProject}
          className="mx-4 mb-3 space-y-2.5 rounded-xl bg-white p-3.5 shadow-sm ring-1 ring-black/[0.08] dark:bg-[#1c1c21] dark:ring-white/[0.09]"
        >
          <div className="text-xs font-semibold text-neutral-800 dark:text-neutral-100">
            Create New Project
          </div>
          <input
            type="text"
            autoFocus
            value={newProjName}
            onChange={(e) => setNewProjName(e.target.value)}
            placeholder="Project name (e.g., Apollo Portal)"
            className="w-full rounded-lg bg-black/[0.035] px-3 py-2 text-[13px] text-neutral-900 placeholder-neutral-400 outline-none focus:ring-1 focus:ring-black/20 dark:bg-white/[0.05] dark:text-neutral-100 dark:placeholder-neutral-500 dark:focus:ring-white/20"
          />
          <div className="grid grid-cols-2 gap-1.5">
            <input
              type="text"
              value={newProjCode}
              onChange={(e) => setNewProjCode(e.target.value)}
              placeholder="Task code (optional)"
              className="w-full rounded-lg bg-black/[0.035] px-2.5 py-1.5 text-xs text-neutral-900 placeholder-neutral-400 outline-none focus:ring-1 focus:ring-black/20 dark:bg-white/[0.05] dark:text-neutral-100 dark:placeholder-neutral-500 dark:focus:ring-white/20"
            />
            <input
              type="text"
              value={newProjCodeLabel}
              onChange={(e) => setNewProjCodeLabel(e.target.value)}
              placeholder="Description (optional)"
              className="w-full rounded-lg bg-black/[0.035] px-2.5 py-1.5 text-xs text-neutral-900 placeholder-neutral-400 outline-none focus:ring-1 focus:ring-black/20 dark:bg-white/[0.05] dark:text-neutral-100 dark:placeholder-neutral-500 dark:focus:ring-white/20"
            />
          </div>
          <div className="flex items-center justify-end gap-1.5 pt-0.5">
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
              Create Project
            </button>
          </div>
        </form>
      )}

      {/* Main Sidebar List */}
      <div className="flex-1 space-y-1.5 overflow-y-auto px-3 pb-6">
        {activeProjects.length === 0 ? (
          <div className="px-2 py-4 text-xs text-neutral-500 dark:text-neutral-400">
            Create your first project to see your activities here.
          </div>
        ) : manageMode ? (
          /* MANAGE MODE: Full project, genre, & task-code editing, reordering, and safe delete */
          filteredProjects.map((project, pIdx) => {
            const activeGenres = (project.genres ?? []).filter((g) => !g.archived);
            const activeGenreIds = new Set(activeGenres.map((g) => g.id));
            const activeCodes = project.taskCodes.filter((tc) => !tc.archived);
            const ungroupedCodes = activeCodes.filter(
              (tc) => !tc.genreId || !activeGenreIds.has(tc.genreId),
            );
            const entryCount = entryCountByProject.get(project.id) ?? 0;
            const confirmingDelete = confirmDeleteProjectId === project.id;

            const renderAddCodeInline = (genreId: string | null) => {
              const isAddingHere =
                addingCodeTarget?.projectId === project.id &&
                addingCodeTarget?.genreId === genreId;
              if (!isAddingHere) return null;
              return (
                <div className="space-y-1.5 rounded-lg bg-black/[0.03] p-2 dark:bg-white/[0.035]">
                  <input
                    type="text"
                    autoFocus
                    value={newCodeText}
                    onChange={(e) => setNewCodeText(e.target.value)}
                    placeholder="Code (e.g., ENG-120)"
                    className="w-full rounded bg-white px-2 py-1 text-xs text-neutral-900 outline-none ring-1 ring-black/10 dark:bg-[#232329] dark:text-neutral-100 dark:ring-white/10"
                  />
                  <input
                    type="text"
                    value={newCodeLabel}
                    onChange={(e) => setNewCodeLabel(e.target.value)}
                    placeholder="Description (optional)"
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleCreateCode(project.id, genreId);
                      } else if (e.key === 'Escape') {
                        setAddingCodeTarget(null);
                      }
                    }}
                    className="w-full rounded bg-white px-2 py-1 text-xs text-neutral-900 outline-none ring-1 ring-black/10 dark:bg-[#232329] dark:text-neutral-100 dark:ring-white/10"
                  />
                  <div className="flex justify-end gap-1">
                    <button
                      type="button"
                      onClick={() => setAddingCodeTarget(null)}
                      className="rounded px-2 py-0.5 text-[11px] text-neutral-500"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      disabled={!newCodeText.trim()}
                      onClick={() => handleCreateCode(project.id, genreId)}
                      className="rounded bg-neutral-900 px-2.5 py-0.5 text-[11px] font-medium text-white disabled:opacity-40 dark:bg-neutral-100 dark:text-neutral-900"
                    >
                      Add Code
                    </button>
                  </div>
                </div>
              );
            };

            const renderManageCodeRow = (tc: TaskCode) => {
              const tcIdx = project.taskCodes.findIndex((t) => t.id === tc.id);
              return (
                <div
                  key={tc.id}
                  className="space-y-1 rounded-lg bg-black/[0.025] p-2 text-xs dark:bg-white/[0.03]"
                >
                  <div className="flex items-center gap-1">
                    <input
                      type="text"
                      value={tc.code}
                      aria-label={`Task code ${tc.code}`}
                      onChange={(e) =>
                        onUpdateTaskCode(project.id, tc.id, { code: e.target.value })
                      }
                      className="min-w-0 flex-1 rounded bg-white px-2 py-1 font-medium text-neutral-800 outline-none ring-1 ring-black/[0.07] focus:ring-black/25 dark:bg-[#232329] dark:text-neutral-200 dark:ring-white/[0.08] dark:focus:ring-white/25"
                    />
                    <button
                      type="button"
                      disabled={tcIdx <= 0}
                      onClick={() => onReorderTaskCode(project.id, tc.id, 'up')}
                      title="Move code up"
                      className="rounded p-1 text-neutral-400 hover:text-neutral-800 disabled:opacity-25 dark:hover:text-white"
                    >
                      <ArrowUp className="h-3 w-3" />
                    </button>
                    <button
                      type="button"
                      disabled={tcIdx === -1 || tcIdx === project.taskCodes.length - 1}
                      onClick={() => onReorderTaskCode(project.id, tc.id, 'down')}
                      title="Move code down"
                      className="rounded p-1 text-neutral-400 hover:text-neutral-800 disabled:opacity-25 dark:hover:text-white"
                    >
                      <ArrowDown className="h-3 w-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteTaskCode(project.id, tc.id)}
                      title={`Delete task code ${tc.code}`}
                      className="rounded p-1 text-neutral-400 hover:text-rose-500"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                  <input
                    type="text"
                    value={tc.label}
                    placeholder="Description (optional)"
                    aria-label={`Task label for ${tc.code}`}
                    onChange={(e) =>
                      onUpdateTaskCode(project.id, tc.id, { label: e.target.value })
                    }
                    className="w-full rounded bg-white px-2 py-1 text-neutral-600 outline-none ring-1 ring-black/[0.07] focus:ring-black/25 dark:bg-[#232329] dark:text-neutral-300 dark:ring-white/[0.08] dark:focus:ring-white/25"
                  />
                  {activeGenres.length > 0 && (
                    <select
                      aria-label={`Genre for ${tc.code}`}
                      value={tc.genreId && activeGenreIds.has(tc.genreId) ? tc.genreId : ''}
                      onChange={(e) =>
                        onUpdateTaskCode(project.id, tc.id, {
                          genreId: e.target.value || null,
                        })
                      }
                      className="w-full rounded bg-white px-2 py-1 text-[11px] text-neutral-500 outline-none ring-1 ring-black/[0.07] dark:bg-[#232329] dark:text-neutral-400 dark:ring-white/[0.08]"
                    >
                      <option value="">No genre (direct under project)</option>
                      {activeGenres.map((g) => (
                        <option key={g.id} value={g.id}>
                          Genre: {g.name}
                        </option>
                      ))}
                    </select>
                  )}
                </div>
              );
            };

            return (
              <div
                key={project.id}
                className="space-y-2.5 rounded-xl bg-white p-3 ring-1 ring-black/[0.07] dark:bg-[#1a1a1f] dark:ring-white/[0.08]"
              >
                <div className="flex items-center gap-1.5">
                  <input
                    type="text"
                    value={project.name}
                    aria-label={`Rename ${project.name}`}
                    onChange={(e) => onUpdateProject(project.id, { name: e.target.value })}
                    className="min-w-0 flex-1 rounded-md bg-black/[0.03] px-2 py-1 text-sm font-medium text-neutral-900 outline-none focus:ring-1 focus:ring-black/20 dark:bg-white/[0.04] dark:text-neutral-100 dark:focus:ring-white/20"
                  />
                  <button
                    type="button"
                    disabled={pIdx === 0}
                    onClick={() => onReorderProject(project.id, 'up')}
                    title="Move project up"
                    aria-label={`Move ${project.name} up`}
                    className="rounded p-1 text-neutral-400 hover:bg-black/[0.05] hover:text-neutral-800 disabled:opacity-25 dark:hover:bg-white/[0.06] dark:hover:text-white"
                  >
                    <ArrowUp className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={pIdx === filteredProjects.length - 1}
                    onClick={() => onReorderProject(project.id, 'down')}
                    title="Move project down"
                    aria-label={`Move ${project.name} down`}
                    className="rounded p-1 text-neutral-400 hover:bg-black/[0.05] hover:text-neutral-800 disabled:opacity-25 dark:hover:bg-white/[0.06] dark:hover:text-white"
                  >
                    <ArrowDown className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (entryCount > 0) {
                        setConfirmDeleteProjectId(confirmingDelete ? null : project.id);
                      } else {
                        onDeleteProject(project.id);
                        onShowToast(`Deleted project "${project.name}"`);
                      }
                    }}
                    title={`Delete ${project.name}`}
                    aria-label={`Delete ${project.name}`}
                    className="rounded p-1 text-neutral-400 hover:bg-rose-500/10 hover:text-rose-600 dark:hover:text-rose-400"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>

                {confirmingDelete && (
                  <div className="rounded-lg bg-rose-500/10 p-2.5 text-xs text-rose-900 dark:text-rose-200">
                    <p>
                      Delete <strong>{project.name}</strong>? Your {entryCount} logged{' '}
                      {entryCount === 1 ? 'entry' : 'entries'} will be kept in history.
                    </p>
                    <div className="mt-2 flex justify-end gap-1.5">
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteProjectId(null)}
                        className="rounded px-2 py-1 text-[11px] font-medium hover:bg-black/[0.06] dark:hover:bg-white/[0.08]"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          onDeleteProject(project.id);
                          setConfirmDeleteProjectId(null);
                          onShowToast(`Deleted "${project.name}" (past entries preserved)`);
                        }}
                        className="rounded bg-rose-600 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-rose-700"
                      >
                        Confirm Delete
                      </button>
                    </div>
                  </div>
                )}

                {/* Genres & Nested Task Codes Editor */}
                <div className="space-y-2 pt-0.5">
                  {activeGenres.map((genre, gIdx) => {
                    const genreCodes = activeCodes.filter((tc) => tc.genreId === genre.id);
                    return (
                      <div
                        key={genre.id}
                        className="space-y-1.5 rounded-lg border border-black/[0.07] bg-black/[0.015] p-2 dark:border-white/[0.07] dark:bg-white/[0.02]"
                      >
                        <div className="flex items-center gap-1">
                          <Folder className="h-3.5 w-3.5 shrink-0 text-neutral-400" />
                          <input
                            type="text"
                            value={genre.name}
                            aria-label={`Rename genre ${genre.name}`}
                            onChange={(e) =>
                              onUpdateGenre(project.id, genre.id, { name: e.target.value })
                            }
                            className="min-w-0 flex-1 rounded bg-white px-2 py-1 text-xs font-semibold text-neutral-800 outline-none ring-1 ring-black/[0.06] focus:ring-black/25 dark:bg-[#232329] dark:text-neutral-200 dark:ring-white/[0.08]"
                          />
                          <button
                            type="button"
                            disabled={gIdx === 0}
                            onClick={() => onReorderGenre(project.id, genre.id, 'up')}
                            title="Move genre up"
                            className="rounded p-1 text-neutral-400 hover:text-neutral-800 disabled:opacity-25 dark:hover:text-white"
                          >
                            <ArrowUp className="h-3 w-3" />
                          </button>
                          <button
                            type="button"
                            disabled={gIdx === activeGenres.length - 1}
                            onClick={() => onReorderGenre(project.id, genre.id, 'down')}
                            title="Move genre down"
                            className="rounded p-1 text-neutral-400 hover:text-neutral-800 disabled:opacity-25 dark:hover:text-white"
                          >
                            <ArrowDown className="h-3 w-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              onDeleteGenre(project.id, genre.id);
                              onShowToast(`Removed genre "${genre.name}" (codes kept)`);
                            }}
                            title={`Delete genre ${genre.name}`}
                            aria-label={`Delete genre ${genre.name}`}
                            className="rounded p-1 text-neutral-400 hover:text-rose-500"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        </div>

                        {genreCodes.length > 0 && (
                          <div className="space-y-1.5 pl-2">
                            {genreCodes.map((tc) => renderManageCodeRow(tc))}
                          </div>
                        )}

                        {renderAddCodeInline(genre.id) ?? (
                          <button
                            type="button"
                            onClick={() => {
                              setAddingCodeTarget({ projectId: project.id, genreId: genre.id });
                              setNewCodeText('');
                              setNewCodeLabel('');
                            }}
                            className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] font-medium text-neutral-500 transition hover:bg-black/[0.04] hover:text-neutral-900 dark:text-neutral-400 dark:hover:bg-white/[0.05] dark:hover:text-neutral-100"
                          >
                            <Plus className="h-3 w-3" />
                            Add Code
                          </button>
                        )}
                      </div>
                    );
                  })}

                  {/* Ungrouped Task Codes directly under Project */}
                  {ungroupedCodes.length > 0 && (
                    <div className="space-y-1.5">
                      {ungroupedCodes.map((tc) => renderManageCodeRow(tc))}
                    </div>
                  )}

                  {renderAddCodeInline(null)}

                  {addingGenreForProjectId === project.id && (
                    <div className="space-y-1.5 rounded-lg bg-black/[0.025] p-2 dark:bg-white/[0.03]">
                      <input
                        type="text"
                        autoFocus
                        value={newGenreName}
                        onChange={(e) => setNewGenreName(e.target.value)}
                        placeholder="Genre / folder name"
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            handleCreateGenre(project.id);
                          } else if (e.key === 'Escape') {
                            setAddingGenreForProjectId(null);
                          }
                        }}
                        className="w-full rounded bg-white px-2 py-1 text-xs text-neutral-900 outline-none ring-1 ring-black/10 dark:bg-[#232329] dark:text-neutral-100 dark:ring-white/10"
                      />
                      <div className="flex justify-end gap-1">
                        <button
                          type="button"
                          onClick={() => setAddingGenreForProjectId(null)}
                          className="rounded px-2 py-0.5 text-[11px] text-neutral-500"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          disabled={!newGenreName.trim()}
                          onClick={() => handleCreateGenre(project.id)}
                          className="rounded bg-neutral-900 px-2.5 py-0.5 text-[11px] font-medium text-white disabled:opacity-40 dark:bg-neutral-100 dark:text-neutral-900"
                        >
                          Add Genre
                        </button>
                      </div>
                    </div>
                  )}

                  <div className="flex flex-wrap items-center gap-2 pt-0.5">
                    <button
                      type="button"
                      onClick={() => {
                        setAddingCodeTarget({ projectId: project.id, genreId: null });
                        setNewCodeText('');
                        setNewCodeLabel('');
                      }}
                      className="inline-flex items-center gap-1 rounded-md px-1.5 py-1 text-xs font-medium text-neutral-500 transition hover:bg-black/[0.04] hover:text-neutral-900 dark:text-neutral-400 dark:hover:bg-white/[0.05] dark:hover:text-neutral-100"
                    >
                      <Plus className="h-3 w-3" />
                      Add Task Code
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setAddingGenreForProjectId(project.id);
                        setNewGenreName('');
                      }}
                      className="inline-flex items-center gap-1 rounded-md px-1.5 py-1 text-xs font-medium text-neutral-500 transition hover:bg-black/[0.04] hover:text-neutral-900 dark:text-neutral-400 dark:hover:bg-white/[0.05] dark:hover:text-neutral-100"
                    >
                      <Folder className="h-3 w-3" />
                      Add Genre
                    </button>
                  </div>
                </div>
              </div>
            );
          })
        ) : (
          /* NORMAL MODE: Clean everyday activity switching (PROJ -> -Genre -> --Code) */
          filteredProjects.map((project) => {
            const activeGenres = (project.genres ?? []).filter((g) => !g.archived);
            const activeGenreIds = new Set(activeGenres.map((g) => g.id));
            const activeCodes = project.taskCodes.filter((tc) => !tc.archived);
            const ungroupedCodes = activeCodes.filter(
              (tc) => !tc.genreId || !activeGenreIds.has(tc.genreId),
            );
            const hasChildren = activeGenres.length > 0 || activeCodes.length > 0;
            const q = filter.trim().toLowerCase();
            const isSearching = q.length > 0;
            const isExpanded = expandedIds.has(project.id) || isSearching;
            const isRunningProject = runningEntry?.projectId === project.id;

            const renderTaskCodeButton = (tc: TaskCode) => {
              const isRunningCode =
                runningEntry?.projectId === project.id && runningEntry?.taskCodeId === tc.id;
              return (
                <button
                  key={tc.id}
                  type="button"
                  onClick={() => onSwitchTask(project.id, tc.id)}
                  className={`group/tc flex w-full items-start justify-between gap-2 rounded-lg px-2.5 py-2 text-left transition ${
                    isRunningCode
                      ? 'bg-emerald-500/[0.12] text-emerald-950 ring-1 ring-emerald-500/25 dark:bg-emerald-500/[0.15] dark:text-emerald-100'
                      : 'text-neutral-700 hover:bg-black/[0.045] dark:text-neutral-300 dark:hover:bg-white/[0.055]'
                  }`}
                >
                  <span className="min-w-0 flex-1">
                    <span className="block text-[13px] font-medium text-neutral-900 dark:text-neutral-100">
                      {tc.code}
                    </span>
                    {tc.label && (
                      <span className="mt-0.5 block whitespace-normal break-words text-xs leading-snug text-neutral-500 dark:text-neutral-400">
                        {tc.label}
                      </span>
                    )}
                  </span>

                  {isRunningCode ? (
                    <span className="mt-0.5 inline-flex shrink-0 items-center gap-1.5 text-xs font-medium text-emerald-700 dark:text-emerald-300">
                      <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-500" />
                      Active
                    </span>
                  ) : (
                    <span className="mt-0.5 shrink-0 text-xs font-medium text-neutral-400 opacity-0 transition group-hover/tc:opacity-100 group-focus-within/tc:opacity-100">
                      Start
                    </span>
                  )}
                </button>
              );
            };

            return (
              <div key={project.id} className="space-y-0.5">
                <div
                  className={`group flex items-center gap-1 rounded-lg px-2 py-2 transition ${
                    isRunningProject && !hasChildren
                      ? 'bg-emerald-500/[0.11] text-emerald-950 ring-1 ring-emerald-500/25 dark:bg-emerald-500/[0.14] dark:text-emerald-100'
                      : 'hover:bg-black/[0.045] dark:hover:bg-white/[0.05]'
                  }`}
                >
                  {hasChildren ? (
                    <button
                      type="button"
                      onClick={() => toggleExpand(project.id)}
                      aria-expanded={isExpanded}
                      aria-label={`${isExpanded ? 'Collapse' : 'Expand'} ${project.name}`}
                      className="rounded-md p-1 text-neutral-400 transition hover:bg-black/[0.05] hover:text-neutral-800 dark:text-neutral-500 dark:hover:bg-white/[0.08] dark:hover:text-neutral-200"
                    >
                      {isExpanded ? (
                        <ChevronDown className="h-3.5 w-3.5" />
                      ) : (
                        <ChevronRight className="h-3.5 w-3.5" />
                      )}
                    </button>
                  ) : (
                    <span className="w-5.5 shrink-0" />
                  )}

                  <button
                    type="button"
                    onClick={() => {
                      if (hasChildren) {
                        toggleExpand(project.id);
                      } else {
                        onSwitchTask(project.id, null);
                      }
                    }}
                    title={
                      hasChildren
                        ? `Expand ${project.name} to view folders and codes`
                        : `Start tracking ${project.name}`
                    }
                    className="flex min-w-0 flex-1 items-center justify-between gap-2 pr-1 text-left"
                  >
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[14px] font-medium text-neutral-900 dark:text-neutral-100">
                        {project.name}
                      </span>
                    </span>

                    {isRunningProject && !hasChildren ? (
                      <span className="inline-flex shrink-0 items-center gap-1.5 text-xs font-medium text-emerald-700 dark:text-emerald-300">
                        <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-500" />
                        Active
                      </span>
                    ) : !hasChildren ? (
                      <span className="shrink-0 text-xs font-medium text-neutral-400 opacity-0 transition group-hover:opacity-100 group-focus-within:opacity-100 dark:text-neutral-400">
                        Start
                      </span>
                    ) : (
                      <span className="shrink-0 text-xs text-neutral-400 dark:text-neutral-500">
                        {activeCodes.length}
                      </span>
                    )}
                  </button>
                </div>

                {/* Expanded Genres & Task Activities */}
                {isExpanded && hasChildren && (
                  <div className="space-y-1 pl-6 pr-1 pb-1">
                    {activeGenres.map((genre) => {
                      const allGenreCodes = activeCodes.filter((tc) => tc.genreId === genre.id);
                      const projectMatchesQuery = isSearching && project.name.toLowerCase().includes(q);
                      const genreMatchesQuery = isSearching && genre.name.toLowerCase().includes(q);
                      const matchingCodes = allGenreCodes.filter(
                        (tc) =>
                          tc.code.toLowerCase().includes(q) || tc.label.toLowerCase().includes(q),
                      );
                      if (
                        isSearching &&
                        !projectMatchesQuery &&
                        !genreMatchesQuery &&
                        matchingCodes.length === 0
                      ) {
                        return null;
                      }
                      const visibleGenreCodes =
                        isSearching && !projectMatchesQuery && !genreMatchesQuery
                          ? matchingCodes
                          : allGenreCodes;

                      const isGenreExpanded =
                        expandedGenreIds.has(genre.id) || isSearching;
                      const genreHasRunning = allGenreCodes.some(
                        (tc) =>
                          runningEntry?.projectId === project.id &&
                          runningEntry?.taskCodeId === tc.id,
                      );

                      return (
                        <div key={genre.id} className="space-y-0.5">
                          <button
                            type="button"
                            onClick={() => toggleExpandGenre(genre.id)}
                            aria-expanded={isGenreExpanded}
                            title={`Expand ${genre.name}`}
                            className="flex w-full items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-left text-[13px] font-medium text-neutral-700 transition hover:bg-black/[0.04] dark:text-neutral-300 dark:hover:bg-white/[0.05]"
                          >
                            <span className="flex min-w-0 items-center gap-1.5">
                              {isGenreExpanded ? (
                                <ChevronDown className="h-3 w-3 shrink-0 text-neutral-400" />
                              ) : (
                                <ChevronRight className="h-3 w-3 shrink-0 text-neutral-400" />
                              )}
                              {isGenreExpanded ? (
                                <FolderOpen className="h-3.5 w-3.5 shrink-0 text-neutral-400 dark:text-neutral-500" />
                              ) : (
                                <Folder className="h-3.5 w-3.5 shrink-0 text-neutral-400 dark:text-neutral-500" />
                              )}
                              <span className="truncate">{genre.name}</span>
                            </span>
                            <span className="flex shrink-0 items-center gap-1.5">
                              {genreHasRunning && !isGenreExpanded && (
                                <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-500" />
                              )}
                              <span className="text-[11px] font-normal text-neutral-400 dark:text-neutral-500">
                                {allGenreCodes.length}
                              </span>
                            </span>
                          </button>

                          {isGenreExpanded && (
                            <div className="space-y-0.5 border-l border-black/[0.06] pl-3 ml-3 dark:border-white/[0.07]">
                              {visibleGenreCodes.length > 0 ? (
                                visibleGenreCodes.map(renderTaskCodeButton)
                              ) : (
                                <div className="px-2.5 py-1.5 text-[11px] text-neutral-400 dark:text-neutral-500">
                                  No codes in this genre
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })}

                    {/* Direct (ungrouped) Task Codes under this Project */}
                    {ungroupedCodes
                      .filter(
                        (tc) =>
                          !isSearching ||
                          project.name.toLowerCase().includes(q) ||
                          tc.code.toLowerCase().includes(q) ||
                          tc.label.toLowerCase().includes(q),
                      )
                      .map(renderTaskCodeButton)}
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* Resizable Right Border Handle */}
      <div
        role="separator"
        aria-orientation="vertical"
        aria-label="Resize sidebar"
        onPointerDown={handleResizeStart}
        title="Drag to resize sidebar"
        className="absolute bottom-0 right-0 top-0 w-1.5 cursor-col-resize transition hover:bg-black/10 dark:hover:bg-white/10"
      />
    </aside>
  );
}

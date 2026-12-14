import { useEffect, useState } from 'react';
import { Archive, Pin, Plus, Trash2, X } from 'lucide-react';
import type { Project, TaskCode } from '../domain/types';
import { PROJECT_COLORS } from '../store/timeStore';

interface ProjectsModalProps {
  open: boolean;
  projects: Project[];
  onClose: () => void;
  onAddProject: (input: {
    name: string;
    color?: string;
    pinned?: boolean;
    taskCodes?: Array<{ code: string; label?: string }>;
  }) => void;
  onUpdateProject: (projectId: string, patch: Partial<Omit<Project, 'id'>>) => void;
  onDeleteProject: (projectId: string) => void;
  onAddTaskCode: (
    projectId: string,
    input: { code: string; label?: string; pinned?: boolean },
  ) => void;
  onUpdateTaskCode: (
    projectId: string,
    taskCodeId: string,
    patch: Partial<Omit<TaskCode, 'id'>>,
  ) => void;
  onDeleteTaskCode: (projectId: string, taskCodeId: string) => void;
}

export function ProjectsModal({
  open,
  projects,
  onClose,
  onAddProject,
  onUpdateProject,
  onDeleteProject,
  onAddTaskCode,
  onUpdateTaskCode,
  onDeleteTaskCode,
}: ProjectsModalProps) {
  const [newName, setNewName] = useState('');
  const [newColor, setNewColor] = useState(PROJECT_COLORS[0]);
  const [firstCode, setFirstCode] = useState('');
  const [firstLabel, setFirstLabel] = useState('');
  const [showArchived, setShowArchived] = useState(false);

  const [codeDrafts, setCodeDrafts] = useState<Record<string, { code: string; label: string }>>({});

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const visibleProjects = projects.filter((p) => (showArchived ? true : !p.archived));

  const handleCreateProject = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    onAddProject({
      name: newName,
      color: newColor,
      pinned: true,
      taskCodes: firstCode.trim() ? [{ code: firstCode, label: firstLabel }] : [],
    });
    setNewName('');
    setFirstCode('');
    setFirstLabel('');
    setNewColor(PROJECT_COLORS[(projects.length + 1) % PROJECT_COLORS.length]);
  };

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex justify-end bg-black/40 backdrop-blur-[1px]"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex h-full w-full max-w-xl flex-col border-l border-neutral-200 bg-white shadow-2xl dark:border-neutral-800 dark:bg-neutral-900"
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-neutral-200 px-5 py-4 dark:border-neutral-800">
          <div>
            <h2 className="text-base font-semibold text-neutral-900 dark:text-white">
              Projects &amp; Task Codes
            </h2>
            <p className="text-xs text-neutral-500 dark:text-neutral-400">
              Pin projects to show them in the quick-switch bar. Each project manages its own CCNs.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close projects drawer"
            className="rounded-lg p-1.5 text-neutral-400 hover:bg-neutral-100 hover:text-neutral-700 dark:hover:bg-neutral-800 dark:hover:text-neutral-200"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* New Project Form */}
        <form
          onSubmit={handleCreateProject}
          className="border-b border-neutral-200 bg-neutral-50 px-5 py-3.5 dark:border-neutral-800 dark:bg-neutral-950/50"
        >
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="New project name (e.g. Apollo Portal)"
              className="min-w-[180px] flex-1 rounded-lg border border-neutral-200 bg-white px-3 py-1.5 text-xs text-neutral-900 outline-none focus:border-neutral-400 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-100"
            />
            <div className="flex items-center gap-1">
              {PROJECT_COLORS.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setNewColor(c)}
                  aria-label={`Select color ${c}`}
                  className={`h-4 w-4 rounded-full transition ${
                    newColor === c ? 'ring-2 ring-neutral-900 ring-offset-1 dark:ring-white' : ''
                  }`}
                  style={{ backgroundColor: c }}
                />
              ))}
            </div>
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <input
              type="text"
              value={firstCode}
              onChange={(e) => setFirstCode(e.target.value)}
              placeholder="Initial task code / CCN (optional)"
              className="w-44 rounded-lg border border-neutral-200 bg-white px-2.5 py-1.5 text-xs text-neutral-900 outline-none focus:border-neutral-400 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-100"
            />
            <input
              type="text"
              value={firstLabel}
              onChange={(e) => setFirstLabel(e.target.value)}
              placeholder="Description (optional)"
              className="flex-1 rounded-lg border border-neutral-200 bg-white px-2.5 py-1.5 text-xs text-neutral-900 outline-none focus:border-neutral-400 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-100"
            />
            <button
              type="submit"
              disabled={!newName.trim()}
              className="inline-flex items-center gap-1 rounded-lg bg-neutral-900 px-3 py-1.5 text-xs font-medium text-white transition hover:bg-neutral-800 disabled:opacity-40 dark:bg-neutral-100 dark:text-neutral-900 dark:hover:bg-white"
            >
              <Plus className="h-3.5 w-3.5" />
              Add Project
            </button>
          </div>
        </form>

        {/* Project List */}
        <div className="flex-1 space-y-3 overflow-y-auto px-5 py-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-neutral-500 dark:text-neutral-400">
              {visibleProjects.length} {visibleProjects.length === 1 ? 'project' : 'projects'}
            </span>
            <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs text-neutral-500 dark:text-neutral-400">
              <input
                type="checkbox"
                checked={showArchived}
                onChange={(e) => setShowArchived(e.target.checked)}
                className="h-3.5 w-3.5 rounded border-neutral-300 text-neutral-800"
              />
              Show archived
            </label>
          </div>

          {visibleProjects.map((project) => {
            const draft = codeDrafts[project.id] ?? { code: '', label: '' };
            return (
              <div
                key={project.id}
                className={`rounded-xl border p-3.5 ${
                  project.archived
                    ? 'border-neutral-200/60 bg-neutral-50/50 opacity-70 dark:border-neutral-800 dark:bg-neutral-900/40'
                    : 'border-neutral-200 bg-white dark:border-neutral-800 dark:bg-neutral-900'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex flex-1 items-center gap-2">
                    <span
                      className="h-3 w-3 shrink-0 rounded-full"
                      style={{ backgroundColor: project.color }}
                    />
                    <input
                      type="text"
                      value={project.name}
                      onChange={(e) => onUpdateProject(project.id, { name: e.target.value })}
                      aria-label="Project name"
                      className="w-full rounded px-1.5 py-0.5 text-sm font-semibold text-neutral-900 outline-none focus:bg-neutral-50 focus:ring-1 focus:ring-neutral-400 dark:text-neutral-100 dark:focus:bg-neutral-800"
                    />
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => onUpdateProject(project.id, { pinned: !project.pinned })}
                      title={project.pinned ? 'Unpin from quick-switch bar' : 'Pin to quick-switch bar'}
                      className={`rounded-md p-1.5 transition ${
                        project.pinned
                          ? 'bg-neutral-200 text-neutral-900 dark:bg-neutral-700 dark:text-white'
                          : 'text-neutral-400 hover:bg-neutral-100 dark:hover:bg-neutral-800'
                      }`}
                    >
                      <Pin className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onUpdateProject(project.id, { archived: !project.archived })}
                      title={project.archived ? 'Restore project' : 'Archive project'}
                      className="rounded-md p-1.5 text-neutral-400 hover:bg-neutral-100 hover:text-neutral-700 dark:hover:bg-neutral-800 dark:hover:text-neutral-200"
                    >
                      <Archive className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteProject(project.id)}
                      title="Delete project"
                      className="rounded-md p-1.5 text-neutral-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/50 dark:hover:text-rose-400"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                {/* Task Codes */}
                <div className="mt-3 space-y-1.5 border-t border-neutral-100 pt-2.5 dark:border-neutral-800">
                  {project.taskCodes.map((tc) => (
                    <div key={tc.id} className="flex items-center gap-1.5 text-xs">
                      <input
                        type="text"
                        value={tc.code}
                        onChange={(e) =>
                          onUpdateTaskCode(project.id, tc.id, { code: e.target.value })
                        }
                        aria-label="Task code"
                        className="w-28 rounded border border-neutral-200 bg-neutral-50 px-2 py-1 font-medium text-neutral-800 outline-none focus:border-neutral-400 focus:bg-white dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-200"
                      />
                      <input
                        type="text"
                        value={tc.label}
                        placeholder="Label / description"
                        onChange={(e) =>
                          onUpdateTaskCode(project.id, tc.id, { label: e.target.value })
                        }
                        aria-label="Task label"
                        className="flex-1 rounded border border-neutral-200 bg-neutral-50 px-2 py-1 text-neutral-700 outline-none focus:border-neutral-400 focus:bg-white dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-300"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateTaskCode(project.id, tc.id, { pinned: !tc.pinned })
                        }
                        title="Set as default task code when clicking project favorite"
                        className={`rounded p-1 ${
                          tc.pinned
                            ? 'text-neutral-900 dark:text-white'
                            : 'text-neutral-400 hover:text-neutral-600'
                        }`}
                      >
                        <Pin className="h-3 w-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteTaskCode(project.id, tc.id)}
                        title="Remove task code"
                        className="rounded p-1 text-neutral-400 hover:text-rose-600"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>
                  ))}

                  {/* Add Task Code Row */}
                  <div className="flex items-center gap-1.5 pt-1">
                    <input
                      type="text"
                      value={draft.code}
                      onChange={(e) =>
                        setCodeDrafts((prev) => ({
                          ...prev,
                          [project.id]: { ...draft, code: e.target.value },
                        }))
                      }
                      placeholder="New code (CCN)"
                      className="w-28 rounded border border-dashed border-neutral-300 bg-transparent px-2 py-1 text-xs text-neutral-800 outline-none focus:border-neutral-500 dark:border-neutral-700 dark:text-neutral-200"
                    />
                    <input
                      type="text"
                      value={draft.label}
                      onChange={(e) =>
                        setCodeDrafts((prev) => ({
                          ...prev,
                          [project.id]: { ...draft, label: e.target.value },
                        }))
                      }
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && draft.code.trim()) {
                          e.preventDefault();
                          onAddTaskCode(project.id, draft);
                          setCodeDrafts((prev) => ({
                            ...prev,
                            [project.id]: { code: '', label: '' },
                          }));
                        }
                      }}
                      placeholder="Task description"
                      className="flex-1 rounded border border-dashed border-neutral-300 bg-transparent px-2 py-1 text-xs text-neutral-800 outline-none focus:border-neutral-500 dark:border-neutral-700 dark:text-neutral-200"
                    />
                    <button
                      type="button"
                      disabled={!draft.code.trim()}
                      onClick={() => {
                        if (!draft.code.trim()) return;
                        onAddTaskCode(project.id, draft);
                        setCodeDrafts((prev) => ({
                          ...prev,
                          [project.id]: { code: '', label: '' },
                        }));
                      }}
                      className="inline-flex items-center gap-1 rounded border border-neutral-200 bg-neutral-50 px-2 py-1 text-xs font-medium text-neutral-700 hover:bg-neutral-100 disabled:opacity-40 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-200"
                    >
                      <Plus className="h-3 w-3" />
                      Code
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

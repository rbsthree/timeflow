import { useEffect } from 'react';
import { X } from 'lucide-react';

interface HelpModalProps {
  open: boolean;
  onClose: () => void;
}

export function HelpModal({ open, onClose }: HelpModalProps) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-[1px]"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-2xl border border-black/[0.08] bg-white shadow-2xl dark:border-white/[0.1] dark:bg-[#1b1b20]"
      >
        <div className="flex items-center justify-between border-b border-black/[0.07] px-5 py-4 dark:border-white/[0.08]">
          <h2 className="text-base font-semibold text-neutral-900 dark:text-white">
            Guide &amp; Shortcuts
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close guide"
            className="rounded-lg p-1.5 text-neutral-400 hover:bg-black/[0.05] hover:text-neutral-700 dark:hover:bg-white/[0.06]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-4 p-5 text-sm text-neutral-600 dark:text-neutral-300">
          <div>
            <h3 className="mb-1.5 text-xs font-semibold tracking-wider text-neutral-500 uppercase dark:text-neutral-400">
              Everyday Workflow
            </h3>
            <ul className="space-y-1.5 text-xs leading-relaxed">
              <li>
                • <strong>Start or Switch:</strong> Click any project or task in the left sidebar. Any active timer stops automatically when you switch.
              </li>
              <li>
                • <strong>Edit Entries:</strong> Click any project, task code, start time, end time, or note directly. Yesterday and older days live in <strong>Previous Entries</strong>, where you can search them or add time to any past date.
              </li>
              <li>
                • <strong>Manage Projects:</strong> Click <strong>Manage</strong> in the sidebar to rename, reorder, add task codes, or delete projects without losing past records.
              </li>
              <li>
                • <strong>Timesheet Summary:</strong> Switch to the <strong>Timesheet Summary</strong> tab to view consolidated hours or a Mon–Fri daily grid.
              </li>
            </ul>
          </div>

          <div>
            <h3 className="mb-1.5 text-xs font-semibold tracking-wider text-neutral-500 uppercase dark:text-neutral-400">
              Quick Time Entry
            </h3>
            <ul className="space-y-1 text-xs leading-relaxed">
              <li>
                • Type <code className="rounded bg-black/[0.05] px-1 dark:bg-white/[0.08]">930</code> or{' '}
                <code className="rounded bg-black/[0.05] px-1 dark:bg-white/[0.08]">604p</code> for quick times, or{' '}
                <code className="rounded bg-black/[0.05] px-1 dark:bg-white/[0.08]">now</code> to stamp the current minute.
              </li>
              <li>• Decimal hours round to 0.1h (3 minutes rounds up).</li>
            </ul>
          </div>

          <div>
            <h3 className="mb-1.5 text-xs font-semibold tracking-wider text-neutral-500 uppercase dark:text-neutral-400">
              Keyboard Shortcuts
            </h3>
            <div className="space-y-1.5 text-xs">
              {[
                ['← / →', 'Switch Time Log, Summary & Previous Entries'],
                ['Ctrl / Cmd + K', 'Search projects & tasks'],
                ['Ctrl / Cmd + Z', 'Undo last change'],
                ['Ctrl / Cmd + Shift + Z', 'Redo'],
              ].map(([key, desc]) => (
                <div key={key} className="flex items-center justify-between">
                  <span>{desc}</span>
                  <kbd className="rounded border border-black/[0.1] bg-black/[0.03] px-1.5 py-0.5 text-[11px] font-medium text-neutral-700 dark:border-white/[0.12] dark:bg-white/[0.06] dark:text-neutral-200">
                    {key}
                  </kbd>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

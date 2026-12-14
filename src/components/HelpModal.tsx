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
        className="w-full max-w-md rounded-2xl border border-neutral-200 bg-white shadow-2xl dark:border-neutral-800 dark:bg-neutral-900"
      >
        <div className="flex items-center justify-between border-b border-neutral-200 px-5 py-4 dark:border-neutral-800">
          <h2 className="text-base font-semibold text-neutral-900 dark:text-white">
            Workflow &amp; Shortcuts
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close help"
            className="rounded-lg p-1.5 text-neutral-400 hover:bg-neutral-100 hover:text-neutral-700 dark:hover:bg-neutral-800"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-4 p-5 text-xs text-neutral-600 dark:text-neutral-300">
          <div>
            <h3 className="mb-1.5 font-semibold text-neutral-900 dark:text-neutral-100">
              Forgiving Time Input
            </h3>
            <ul className="space-y-1">
              <li>
                • Type <code className="rounded bg-neutral-100 px-1 dark:bg-neutral-800">604</code> →
                formats to <code className="rounded bg-neutral-100 px-1 dark:bg-neutral-800">6:04</code>{' '}
                with smart AM/PM inference (End Time always follows Start Time).
              </li>
              <li>
                • Type <code className="rounded bg-neutral-100 px-1 dark:bg-neutral-800">604p</code>,{' '}
                <code className="rounded bg-neutral-100 px-1 dark:bg-neutral-800">1430</code>, or{' '}
                <code className="rounded bg-neutral-100 px-1 dark:bg-neutral-800">now</code> for instant
                stamping.
              </li>
              <li>
                • Clear an End time to reopen a stopped entry, or press <kbd className="rounded bg-neutral-100 px-1 dark:bg-neutral-800">Shift+Enter</kbd> on a row to insert a blank block above.
              </li>
              <li>• 0.1-hour rounding rounds up at 3 minutes (180s), matching Time.xlsm.</li>
            </ul>
          </div>

          <div>
            <h3 className="mb-1.5 font-semibold text-neutral-900 dark:text-neutral-100">
              Keyboard Shortcuts
            </h3>
            <div className="space-y-1.5">
              {[
                ['Ctrl / Cmd + K', 'Jump to Quick Switch search'],
                ['Shift + Enter (on a row)', 'Insert blank entry above'],
                ['Ctrl / Cmd + Z', 'Undo (persists across reloads)'],
                ['Ctrl / Cmd + Shift + Z', 'Redo'],
              ].map(([key, desc]) => (
                <div key={key} className="flex items-center justify-between">
                  <span>{desc}</span>
                  <kbd className="rounded border border-neutral-200 bg-neutral-50 px-1.5 py-0.5 text-[11px] font-medium text-neutral-700 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-200">
                    {key}
                  </kbd>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-xl border border-neutral-200 bg-neutral-50 p-3 text-[11px] text-neutral-700 dark:border-neutral-800 dark:bg-neutral-800/60 dark:text-neutral-300">
            <strong>Windows Tip:</strong> Open this file in Microsoft Edge and click{' '}
            <em>Menu (⋯) → Apps → Install this site as an app</em> (or double-click{' '}
            <code>Open-TimeFlow-Windows.bat</code>) to run it in its own borderless desktop window.
          </div>
        </div>
      </div>
    </div>
  );
}

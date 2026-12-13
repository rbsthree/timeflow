import { X } from 'lucide-react';

interface HelpModalProps {
  open: boolean;
  onClose: () => void;
}

export function HelpModal({ open, onClose }: HelpModalProps) {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/35 p-4 backdrop-blur-[1px]">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4 dark:border-slate-800">
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">
            Workflow &amp; Shortcuts
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close help"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-4 p-5 text-xs text-slate-600 dark:text-slate-300">
          <div>
            <h3 className="mb-1.5 font-semibold text-slate-800 dark:text-slate-100">
              Forgiving Time Input
            </h3>
            <ul className="space-y-1">
              <li>
                • Type <code className="rounded bg-slate-100 px-1 dark:bg-slate-800">604</code> →
                formats to <code className="rounded bg-slate-100 px-1 dark:bg-slate-800">6:04</code>{' '}
                with smart AM/PM inference (End Time always follows Start Time).
              </li>
              <li>
                • Type <code className="rounded bg-slate-100 px-1 dark:bg-slate-800">604p</code>,{' '}
                <code className="rounded bg-slate-100 px-1 dark:bg-slate-800">1430</code>, or{' '}
                <code className="rounded bg-slate-100 px-1 dark:bg-slate-800">now</code> for instant
                stamping.
              </li>
              <li>• 0.1-hour rounding rounds up at 3 minutes (180s), matching Time.xlsm.</li>
            </ul>
          </div>

          <div>
            <h3 className="mb-1.5 font-semibold text-slate-800 dark:text-slate-100">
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
                  <kbd className="rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[11px] font-medium text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
                    {key}
                  </kbd>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-xl border border-indigo-200/70 bg-indigo-50/50 p-3 text-[11px] text-indigo-950 dark:border-indigo-900/50 dark:bg-indigo-950/30 dark:text-indigo-200">
            <strong>Windows Tip:</strong> Open this file in Microsoft Edge and click{' '}
            <em>Menu (⋯) → Apps → Install this site as an app</em> (or double-click{' '}
            <code>Open-TimeFlow-Windows.bat</code>) to run it in its own borderless desktop window.
          </div>
        </div>
      </div>
    </div>
  );
}

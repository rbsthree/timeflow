import { useRef } from 'react';
import { Download, FileSpreadsheet, RotateCcw, Sparkles, Upload, X } from 'lucide-react';
import { consolidateEntries } from '../domain/consolidation';
import { toDateKey } from '../domain/timeParser';
import type { AppData, AppSettings } from '../domain/types';
import { validateImportedData } from '../store/timeStore';
import { buildConsolidatedCsv, buildRawLogCsv, downloadTextFile } from '../utils/export';

interface SettingsAndBackupModalProps {
  open: boolean;
  data: AppData;
  onClose: () => void;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  onImportData: (data: AppData) => void;
  onLoadSample: () => void;
  onResetAll: () => void;
  onShowToast: (msg: string) => void;
}

export function SettingsAndBackupModal({
  open,
  data,
  onClose,
  onUpdateSettings,
  onImportData,
  onLoadSample,
  onResetAll,
  onShowToast,
}: SettingsAndBackupModalProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);

  if (!open) return null;

  const { settings } = data;
  const todayKey = toDateKey();

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = validateImportedData(JSON.parse(text));
      if (!parsed) {
        onShowToast('Invalid backup file format');
        return;
      }
      onImportData(parsed);
      onShowToast('Backup restored successfully');
      onClose();
    } catch {
      onShowToast('Could not read JSON backup file');
    } finally {
      e.target.value = '';
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/35 p-4 backdrop-blur-[1px]">
      <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4 dark:border-slate-800">
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">
            Preferences &amp; Backups
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close settings"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-5 p-5 text-xs">
          {/* Calculation Rules */}
          <div className="space-y-3">
            <h3 className="font-semibold tracking-wide text-slate-500 uppercase dark:text-slate-400">
              Time &amp; Consolidation Rules
            </h3>

            <div className="space-y-1.5">
              <span className="block font-medium text-slate-700 dark:text-slate-200">
                Consolidation rounding method
              </span>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={() => onUpdateSettings({ roundingMode: 'exact_sum_then_round' })}
                  className={`rounded-xl border p-2.5 text-left transition ${
                    settings.roundingMode === 'exact_sum_then_round'
                      ? 'border-indigo-500 bg-indigo-50/70 text-indigo-950 dark:bg-indigo-950/40 dark:text-indigo-100'
                      : 'border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800'
                  }`}
                >
                  <div className="font-semibold">Sum exact times first</div>
                  <div className="mt-0.5 text-[11px] opacity-80">
                    Adds original timestamps per project, then rounds once to 0.1h.
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => onUpdateSettings({ roundingMode: 'segment_round_then_sum' })}
                  className={`rounded-xl border p-2.5 text-left transition ${
                    settings.roundingMode === 'segment_round_then_sum'
                      ? 'border-indigo-500 bg-indigo-50/70 text-indigo-950 dark:bg-indigo-950/40 dark:text-indigo-100'
                      : 'border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800'
                  }`}
                >
                  <div className="font-semibold">Round each block first</div>
                  <div className="mt-0.5 text-[11px] opacity-80">
                    Rounds each entry to 0.1h individually before adding (Time.xlsm style).
                  </div>
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <span className="font-medium text-slate-700 dark:text-slate-200">Time display</span>
              <div className="inline-flex rounded-lg bg-slate-100 p-0.5 dark:bg-slate-800">
                {(['12h', '24h'] as const).map((fmt) => (
                  <button
                    key={fmt}
                    type="button"
                    onClick={() => onUpdateSettings({ timeFormat: fmt })}
                    className={`rounded-md px-3 py-1 font-medium ${
                      settings.timeFormat === fmt
                        ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-700 dark:text-white'
                        : 'text-slate-500'
                    }`}
                  >
                    {fmt === '12h' ? '12-hour (6:04 PM)' : '24-hour (18:04)'}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <span className="font-medium text-slate-700 dark:text-slate-200">Week starts on</span>
              <div className="inline-flex rounded-lg bg-slate-100 p-0.5 dark:bg-slate-800">
                {[
                  { val: 1 as const, label: 'Monday' },
                  { val: 0 as const, label: 'Sunday' },
                ].map((opt) => (
                  <button
                    key={opt.val}
                    type="button"
                    onClick={() => onUpdateSettings({ weekStartsOn: opt.val })}
                    className={`rounded-md px-3 py-1 font-medium ${
                      settings.weekStartsOn === opt.val
                        ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-700 dark:text-white'
                        : 'text-slate-500'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Export & Backup */}
          <div className="space-y-2.5 border-t border-slate-200 pt-4 dark:border-slate-800">
            <h3 className="font-semibold tracking-wide text-slate-500 uppercase dark:text-slate-400">
              Backups &amp; Exports
            </h3>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  downloadTextFile(
                    `timeflow-backup-${todayKey}.json`,
                    JSON.stringify(data, null, 2),
                    'application/json',
                  );
                  onShowToast('JSON backup downloaded');
                }}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
              >
                <Download className="h-3.5 w-3.5" />
                Backup JSON
              </button>

              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
              >
                <Upload className="h-3.5 w-3.5" />
                Restore JSON
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept=".json,application/json"
                onChange={handleImportFile}
                className="hidden"
              />

              <button
                type="button"
                onClick={() => {
                  const res = consolidateEntries({
                    entries: data.entries,
                    projects: data.projects,
                    roundingMode: settings.roundingMode,
                  });
                  downloadTextFile(
                    `timeflow-consolidated-${todayKey}.csv`,
                    buildConsolidatedCsv(res),
                    'text/csv',
                  );
                }}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
              >
                <FileSpreadsheet className="h-3.5 w-3.5" />
                Consolidated CSV
              </button>

              <button
                type="button"
                onClick={() => {
                  downloadTextFile(
                    `timeflow-log-${todayKey}.csv`,
                    buildRawLogCsv(data, settings.timeFormat),
                    'text/csv',
                  );
                }}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
              >
                <FileSpreadsheet className="h-3.5 w-3.5" />
                Full Log CSV
              </button>
            </div>
          </div>

          {/* Workspace Utilities */}
          <div className="flex items-center justify-between border-t border-slate-200 pt-4 dark:border-slate-800">
            <button
              type="button"
              onClick={() => {
                onLoadSample();
                onShowToast('Sample day loaded');
                onClose();
              }}
              className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 font-medium text-indigo-600 hover:bg-indigo-50 dark:text-indigo-400 dark:hover:bg-indigo-950/50"
            >
              <Sparkles className="h-3.5 w-3.5" />
              Load Sample Day
            </button>
            <button
              type="button"
              onClick={() => {
                onResetAll();
                onShowToast('Workspace cleared (Ctrl+Z to undo)');
                onClose();
              }}
              className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 font-medium text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-950/50"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Clear Workspace
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

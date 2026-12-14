import { useEffect, useRef } from 'react';
import { Download, FileSpreadsheet, RotateCcw, Sparkles, Upload, X } from 'lucide-react';
import { consolidateEntries } from '../domain/consolidation';
import { toDateKey } from '../domain/timeParser';
import type { AppData, AppSettings } from '../domain/types';
import { validateImportedData } from '../store/timeStore';
import { buildConsolidatedCsv, buildRawLogCsv, downloadTextFile } from '../utils/export';

interface SettingsAndBackupModalProps {
  open: boolean;
  data: AppData;
  lastBackupAt: number | null;
  onClose: () => void;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  onImportData: (data: AppData) => void;
  onRecordBackup: () => void;
  onLoadSample: () => void;
  onResetAll: () => void;
  onShowToast: (msg: string) => void;
}

export function SettingsAndBackupModal({
  open,
  data,
  lastBackupAt,
  onClose,
  onUpdateSettings,
  onImportData,
  onRecordBackup,
  onLoadSample,
  onResetAll,
  onShowToast,
}: SettingsAndBackupModalProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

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
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-[1px]"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg rounded-2xl border border-neutral-200 bg-white shadow-2xl dark:border-neutral-800 dark:bg-neutral-900"
      >
        <div className="flex items-center justify-between border-b border-neutral-200 px-5 py-4 dark:border-neutral-800">
          <h2 className="text-base font-semibold text-neutral-900 dark:text-white">
            Preferences &amp; Backups
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close settings"
            className="rounded-lg p-1.5 text-neutral-400 hover:bg-neutral-100 hover:text-neutral-700 dark:hover:bg-neutral-800"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-5 p-5 text-xs">
          {/* Calculation Rules */}
          <div className="space-y-3">
            <h3 className="font-semibold tracking-wide text-neutral-500 uppercase dark:text-neutral-400">
              Time &amp; Consolidation Rules
            </h3>

            <div className="space-y-1.5">
              <span className="block font-medium text-neutral-700 dark:text-neutral-200">
                Consolidation rounding method
              </span>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={() => onUpdateSettings({ roundingMode: 'exact_sum_then_round' })}
                  className={`rounded-xl border p-2.5 text-left transition ${
                    settings.roundingMode === 'exact_sum_then_round'
                      ? 'border-neutral-900 bg-neutral-100 text-neutral-950 dark:border-neutral-200 dark:bg-neutral-800 dark:text-white'
                      : 'border-neutral-200 text-neutral-600 hover:bg-neutral-50 dark:border-neutral-700 dark:text-neutral-300 dark:hover:bg-neutral-800/60'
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
                      ? 'border-neutral-900 bg-neutral-100 text-neutral-950 dark:border-neutral-200 dark:bg-neutral-800 dark:text-white'
                      : 'border-neutral-200 text-neutral-600 hover:bg-neutral-50 dark:border-neutral-700 dark:text-neutral-300 dark:hover:bg-neutral-800/60'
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
              <span className="font-medium text-neutral-700 dark:text-neutral-200">Time display</span>
              <div className="inline-flex rounded-lg bg-neutral-100 p-0.5 dark:bg-neutral-800">
                {(['12h', '24h'] as const).map((fmt) => (
                  <button
                    key={fmt}
                    type="button"
                    onClick={() => onUpdateSettings({ timeFormat: fmt })}
                    className={`rounded-md px-3 py-1 font-medium ${
                      settings.timeFormat === fmt
                        ? 'bg-white text-neutral-900 shadow-xs dark:bg-neutral-700 dark:text-white'
                        : 'text-neutral-500'
                    }`}
                  >
                    {fmt === '12h' ? '12-hour (6:04 PM)' : '24-hour (18:04)'}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <span className="font-medium text-neutral-700 dark:text-neutral-200">Week starts on</span>
              <div className="inline-flex rounded-lg bg-neutral-100 p-0.5 dark:bg-neutral-800">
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
                        ? 'bg-white text-neutral-900 shadow-xs dark:bg-neutral-700 dark:text-white'
                        : 'text-neutral-500'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <label className="flex cursor-pointer items-center justify-between gap-3 pt-1">
              <span className="font-medium text-neutral-700 dark:text-neutral-200">
                Include active live timer in summary totals
              </span>
              <input
                type="checkbox"
                checked={settings.includeLiveTimerInSummary}
                onChange={(e) =>
                  onUpdateSettings({ includeLiveTimerInSummary: e.target.checked })
                }
                className="h-4 w-4 rounded border-neutral-300 text-neutral-900 focus:ring-neutral-500 dark:border-neutral-600"
              />
            </label>
          </div>

          {/* Export & Backup */}
          <div className="space-y-2.5 border-t border-neutral-200 pt-4 dark:border-neutral-800">
            <div className="flex items-center justify-between">
              <h3 className="font-semibold tracking-wide text-neutral-500 uppercase dark:text-neutral-400">
                Backups &amp; Exports
              </h3>
              <span className="text-[11px] text-neutral-400 dark:text-neutral-500">
                {lastBackupAt
                  ? `Last backup: ${new Date(lastBackupAt).toLocaleDateString()}`
                  : 'No JSON backup yet'}
              </span>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  downloadTextFile(
                    `timeflow-backup-${todayKey}.json`,
                    JSON.stringify(data, null, 2),
                    'application/json',
                  );
                  onRecordBackup();
                  onShowToast('JSON backup downloaded');
                }}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-neutral-200 bg-neutral-50 px-3 py-2 font-medium text-neutral-700 hover:bg-neutral-100 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-200"
              >
                <Download className="h-3.5 w-3.5" />
                Backup JSON
              </button>

              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-neutral-200 bg-neutral-50 px-3 py-2 font-medium text-neutral-700 hover:bg-neutral-100 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-200"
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
                className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-neutral-200 bg-neutral-50 px-3 py-2 font-medium text-neutral-700 hover:bg-neutral-100 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-200"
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
                className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-neutral-200 bg-neutral-50 px-3 py-2 font-medium text-neutral-700 hover:bg-neutral-100 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-200"
              >
                <FileSpreadsheet className="h-3.5 w-3.5" />
                Full Log CSV
              </button>
            </div>
          </div>

          {/* Workspace Utilities */}
          <div className="flex items-center justify-between border-t border-neutral-200 pt-4 dark:border-neutral-800">
            <button
              type="button"
              onClick={() => {
                onLoadSample();
                onShowToast('Sample day loaded');
                onClose();
              }}
              className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 font-medium text-neutral-700 hover:bg-neutral-100 dark:text-neutral-200 dark:hover:bg-neutral-800"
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

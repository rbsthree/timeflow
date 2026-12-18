export type RoundingMode = 'exact_sum_then_round' | 'segment_round_then_sum';
export type TimeFormat = '12h' | '24h';
export type ThemeMode = 'light' | 'dark';

export interface ProjectGenre {
  id: string;
  name: string;
  archived?: boolean;
}

export interface TaskCode {
  id: string;
  code: string;
  label: string;
  genreId?: string | null;
  pinned?: boolean;
  archived?: boolean;
}

export interface Project {
  id: string;
  name: string;
  color: string;
  pinned: boolean;
  archived: boolean;
  createdAt: number;
  genres?: ProjectGenre[];
  taskCodes: TaskCode[];
}

export interface TimeEntry {
  id: string;
  /** Local calendar date key YYYY-MM-DD */
  dateKey: string;
  projectId: string;
  taskCodeId: string | null;
  /** Preserved display names so deleting/modifying projects never corrupts past records */
  projectNameSnapshot?: string;
  taskCodeSnapshot?: string;
  taskLabelSnapshot?: string;
  /** Exact epoch milliseconds */
  startTimeMs: number;
  /** Exact epoch milliseconds, or null if currently running */
  endTimeMs: number | null;
  notes: string;
  createdAt: number;
}

export interface AppSettings {
  roundingMode: RoundingMode;
  timeFormat: TimeFormat;
  autoCloseRunningOnSwitch: boolean;
  includeLiveTimerInSummary: boolean;
  theme: ThemeMode;
  weekStartsOn: 0 | 1; // 0 = Sunday, 1 = Monday
}

export interface AppData {
  version: number;
  projects: Project[];
  entries: TimeEntry[];
  settings: AppSettings;
}

export interface ConsolidatedTaskCodeRow {
  taskCodeId: string | null;
  code: string;
  label: string;
  exactSeconds: number;
  /** Exact sum of entries rounded once to 0.1 hr */
  exactRoundedHours: number;
  /** Sum of each segment rounded individually to 0.1 hr */
  segmentRoundedHours: number;
  /** Display hours according to settings.roundingMode */
  displayHours: number;
  entries: TimeEntry[];
  hasRunning: boolean;
  runningStartMs: number | null;
}

export interface ConsolidatedProjectRow {
  projectId: string;
  projectName: string;
  projectColor: string;
  exactSeconds: number;
  exactRoundedHours: number;
  segmentRoundedHours: number;
  displayHours: number;
  entryCount: number;
  hasRunning: boolean;
  taskCodes: ConsolidatedTaskCodeRow[];
  entries: TimeEntry[];
}

export interface ConsolidationResult {
  projects: ConsolidatedProjectRow[];
  totalExactSeconds: number;
  totalExactRoundedHours: number;
  totalSegmentRoundedHours: number;
  totalDisplayHours: number;
  totalEntryCount: number;
  hasRunning: boolean;
}

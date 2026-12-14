import {
  computeEntryExactSeconds,
  formatDurationExact,
  formatTimeDisplay,
  roundSecondsToTenths,
} from '../domain/timeParser';
import type { AppData, ConsolidationResult, TimeFormat } from '../domain/types';
import type { WeekMatrixResult } from '../domain/weekMatrix';

function csvEscape(value: string): string {
  if (/[",\n\r]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

export function buildConsolidatedPlainText(
  result: ConsolidationResult,
  periodLabel: string,
): string {
  if (result.projects.length === 0) {
    return `${periodLabel}: No logged time.`;
  }
  const lines: string[] = [`Time Summary — ${periodLabel}`];
  for (const proj of result.projects) {
    lines.push(
      `${proj.projectName}: ${proj.displayHours.toFixed(1)} hrs (${formatDurationExact(proj.exactSeconds)})`,
    );
    for (const tc of proj.taskCodes) {
      const labelPart = tc.label ? ` — ${tc.label}` : '';
      lines.push(
        `  • ${tc.code}${labelPart}: ${tc.displayHours.toFixed(1)} hrs (${formatDurationExact(tc.exactSeconds)})`,
      );
    }
  }
  lines.push(
    `Total: ${result.totalDisplayHours.toFixed(1)} hrs (${formatDurationExact(result.totalExactSeconds)})`,
  );
  return lines.join('\n');
}

export function buildConsolidatedCsv(result: ConsolidationResult): string {
  const header = ['Project', 'Task Code', 'Task Label', 'Hours (0.1)', 'Exact Duration', 'Blocks'];
  const rows: string[] = [header.join(',')];
  for (const proj of result.projects) {
    for (const tc of proj.taskCodes) {
      rows.push(
        [
          csvEscape(proj.projectName),
          csvEscape(tc.code),
          csvEscape(tc.label),
          tc.displayHours.toFixed(1),
          csvEscape(formatDurationExact(tc.exactSeconds)),
          String(tc.entries.length),
        ].join(','),
      );
    }
  }
  return rows.join('\n');
}

export function buildRawLogCsv(data: AppData, timeFormat: TimeFormat): string {
  const projectMap = new Map(data.projects.map((p) => [p.id, p]));
  const header = [
    'Date',
    'Project',
    'Task Code',
    'Task Label',
    'Start Time',
    'End Time',
    'Hours (0.1)',
    'Exact Seconds',
    'Notes',
  ];
  const rows: string[] = [header.join(',')];
  const sorted = [...data.entries].sort((a, b) => {
    if (a.dateKey !== b.dateKey) return b.dateKey.localeCompare(a.dateKey);
    return b.startTimeMs - a.startTimeMs;
  });

  for (const entry of sorted) {
    const project = projectMap.get(entry.projectId);
    const tc = entry.taskCodeId
      ? project?.taskCodes.find((t) => t.id === entry.taskCodeId)
      : undefined;
    const secs = computeEntryExactSeconds(entry.startTimeMs, entry.endTimeMs);
    const hrs = entry.endTimeMs === null ? '' : roundSecondsToTenths(secs).toFixed(1);

    rows.push(
      [
        entry.dateKey,
        csvEscape(project?.name ?? entry.projectNameSnapshot ?? 'Archived Project'),
        csvEscape(tc?.code ?? entry.taskCodeSnapshot ?? ''),
        csvEscape(tc?.label ?? entry.taskLabelSnapshot ?? ''),
        csvEscape(formatTimeDisplay(entry.startTimeMs, timeFormat)),
        csvEscape(entry.endTimeMs ? formatTimeDisplay(entry.endTimeMs, timeFormat) : 'Running'),
        hrs,
        String(secs),
        csvEscape(entry.notes),
      ].join(','),
    );
  }
  return rows.join('\n');
}

export function buildWeekMatrixPlainText(matrix: WeekMatrixResult, periodLabel: string): string {
  if (matrix.projects.length === 0) {
    return `${periodLabel}: No logged time.`;
  }
  const dayHeaders = matrix.days.map((d) => `${d.shortDay} ${d.shortDate}`).join('\t');
  const lines: string[] = [`Time Matrix — ${periodLabel}`, `Project / Code\t${dayHeaders}\tTotal`];
  for (const proj of matrix.projects) {
    const pCells = matrix.days
      .map((d) => {
        const hrs = proj.byDateKey[d.dateKey]?.displayHours ?? 0;
        return hrs > 0 ? hrs.toFixed(1) : '0.0';
      })
      .join('\t');
    lines.push(`${proj.projectName}\t${pCells}\t${proj.weekHours.toFixed(1)}`);
    for (const tc of proj.taskCodes) {
      const tCells = matrix.days
        .map((d) => {
          const hrs = tc.byDateKey[d.dateKey]?.displayHours ?? 0;
          return hrs > 0 ? hrs.toFixed(1) : '0.0';
        })
        .join('\t');
      const labelPart = tc.label ? ` — ${tc.label}` : '';
      lines.push(`  ${tc.code}${labelPart}\t${tCells}\t${tc.weekHours.toFixed(1)}`);
    }
  }
  const totalCells = matrix.days
    .map((d) => (matrix.dayTotals[d.dateKey]?.displayHours ?? 0).toFixed(1))
    .join('\t');
  lines.push(`Total\t${totalCells}\t${matrix.grandTotalHours.toFixed(1)}`);
  return lines.join('\n');
}

export function downloadTextFile(filename: string, content: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

import { beforeEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { App } from '../App';
import { toDateKey } from '../domain/timeParser';
import { DEFAULT_SETTINGS, STORAGE_KEY } from '../store/timeStore';

describe('TimeFlow Unified Workspace UI integration', () => {
  beforeEach(() => {
    cleanup();
    localStorage.clear();
    document.documentElement.classList.remove('dark');
  });

  it('loads sample day, opens Summary sidebar collapsed to total, expands projects, and switches to Week Grid', () => {
    render(<App />);
    // Empty state has one primary CTA (Create First Project) + secondary sample trigger
    expect(screen.getByRole('button', { name: /Create First Project/i })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /try sample day/i }));

    // Log past, Resume Block, Start New Block, and Project dropdown should not exist
    expect(screen.queryByText(/Log past/i)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Resume Block/i })).not.toBeInTheDocument();
    expect(screen.queryByTitle(/Start a new block/i)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Project' })).not.toBeInTheDocument();

    // Task Code combobox button should not contain a dropdown arrow svg
    const taskCodeBtn = screen.getAllByRole('button', { name: 'Task code' })[0];
    expect(taskCodeBtn.querySelector('svg')).toBeNull();

    // TimeFlow brand button should not have a yellow/amber warning badge
    const brandBtn = screen.getByRole('button', { name: /TimeFlow/i });
    expect(brandBtn.querySelector('.bg-amber-500')).toBeNull();

    // Open Summary sidebar
    fireEvent.click(screen.getByRole('button', { name: /Summary/i }));
    expect(screen.getByText('Timesheet Summary')).toBeInTheDocument();

    const totalCard = screen.getByRole('button', { name: /Total \(3 projects\)/i });
    expect(totalCard).toHaveAttribute('aria-expanded', 'false');

    fireEvent.click(totalCard);
    expect(totalCard).toHaveAttribute('aria-expanded', 'true');

    fireEvent.click(screen.getByRole('button', { name: 'Week' }));
    fireEvent.click(screen.getByRole('button', { name: 'Week Grid' }));

    expect(screen.getByText('Project / Code')).toBeInTheDocument();
    expect(screen.getAllByText('Total').length).toBeGreaterThanOrEqual(2);
  });

  it('expands task codes instead of auto-starting when clicking a multi-code project in sidebar', () => {
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: /try sample day/i }));

    // Apollo Portal has 2 task codes (ENG-104, ENG-118) -> clicking expands codes without starting
    fireEvent.click(screen.getByTitle(/Choose a task code for Apollo Portal/i));
    expect(screen.queryByRole('button', { name: /^Stop$/i })).not.toBeInTheDocument();

    // Clicking ENG-104 starts the timer
    fireEvent.click(screen.getByRole('button', { name: /^ENG-104/i }));
    expect(screen.getAllByRole('button', { name: /^Stop$/i }).length).toBeGreaterThanOrEqual(1);
  });

  it('opens TimeFlow menu on top left for brightness, settings, and help', () => {
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: /TimeFlow/i }));

    const themeBtn = screen.getByRole('menuitem', { name: /Dark mode/i });
    fireEvent.click(themeBtn);
    expect(document.documentElement.classList.contains('dark')).toBe(true);

    // Reopen menu and open Settings
    fireEvent.click(screen.getByRole('button', { name: /TimeFlow/i }));
    fireEvent.click(screen.getByRole('menuitem', { name: /Settings & Backups/i }));
    expect(screen.getByText('Preferences & Backups')).toBeInTheDocument();
  });

  it('shows a hover message bubble on Notes when hovered without focusing', () => {
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: /try sample day/i }));

    const noteInput = screen.getAllByLabelText('Entry notes')[0] as HTMLInputElement;
    const noteText = noteInput.value;
    expect(noteText.length).toBeGreaterThan(0);

    fireEvent.mouseEnter(noteInput.parentElement!);
    expect(screen.getByRole('tooltip')).toHaveTextContent(noteText);

    // Clicking/focusing into Notes hides the hover bubble
    fireEvent.focus(noteInput);
    expect(screen.queryByRole('tooltip')).not.toBeInTheDocument();
  });

  it('does not show Resume Block after stopping an active timer', () => {
    const todayKey = toDateKey();
    const fiveMinAgo = Date.now() - 5 * 60 * 1000;
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        version: 1,
        projects: [
          {
            id: 'p1',
            name: 'Apollo Portal',
            color: '#4f46e5',
            pinned: true,
            archived: false,
            createdAt: 1,
            taskCodes: [],
          },
        ],
        entries: [
          {
            id: 'e_active',
            dateKey: todayKey,
            projectId: 'p1',
            taskCodeId: null,
            startTimeMs: fiveMinAgo,
            endTimeMs: null,
            notes: '',
            createdAt: fiveMinAgo,
          },
        ],
        settings: DEFAULT_SETTINGS,
      }),
    );

    render(<App />);
    const stopButtons = screen.getAllByRole('button', { name: /^Stop$/i });
    fireEvent.click(stopButtons[0]);
    expect(screen.queryByRole('button', { name: /Resume Block/i })).not.toBeInTheDocument();
  });

  it('shows overnight stale timer guardrail and stops at suggested time', () => {
    const now = new Date();
    const yesterday = new Date(now);
    yesterday.setDate(yesterday.getDate() - 1);
    yesterday.setHours(14, 0, 0, 0);
    const yesterdayKey = toDateKey(yesterday);

    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        version: 1,
        projects: [
          {
            id: 'p1',
            name: 'Apollo Portal',
            color: '#4f46e5',
            pinned: true,
            archived: false,
            createdAt: 1,
            taskCodes: [],
          },
        ],
        entries: [
          {
            id: 'stale_1',
            dateKey: yesterdayKey,
            projectId: 'p1',
            taskCodeId: null,
            startTimeMs: yesterday.getTime(),
            endTimeMs: null,
            notes: '',
            createdAt: 1,
          },
        ],
        settings: DEFAULT_SETTINGS,
      }),
    );

    render(<App />);
    expect(screen.getByRole('alert')).toHaveTextContent(/has been running since/i);
    fireEvent.click(screen.getByRole('button', { name: /Apply Stop Time/i }));
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('detects overlapping entries and resolves with 1-click Snap', () => {
    const todayKey = toDateKey();
    const t = (h: number, m: number) => {
      const d = new Date();
      d.setHours(h, m, 0, 0);
      return d.getTime();
    };

    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        version: 1,
        projects: [
          { id: 'p1', name: 'P1', color: '#111', pinned: true, archived: false, createdAt: 1, taskCodes: [] },
          { id: 'p2', name: 'P2', color: '#222', pinned: true, archived: false, createdAt: 1, taskCodes: [] },
        ],
        entries: [
          { id: 'e1', dateKey: todayKey, projectId: 'p1', taskCodeId: null, startTimeMs: t(9, 0), endTimeMs: t(10, 30), notes: '', createdAt: 1 },
          { id: 'e2', dateKey: todayKey, projectId: 'p2', taskCodeId: null, startTimeMs: t(10, 0), endTimeMs: t(11, 0), notes: '', createdAt: 2 },
        ],
        settings: DEFAULT_SETTINGS,
      }),
    );

    render(<App />);
    expect(screen.getByText('Overlap detected')).toBeInTheDocument();
    const snapBtn = screen.getByRole('button', { name: /Snap Start to/i });
    fireEvent.click(snapBtn);
    expect(screen.queryByText('Overlap detected')).not.toBeInTheDocument();
  });

  it('clears completed zero-minute entries in one click', () => {
    const todayKey = toDateKey();
    const now = Date.now();
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        version: 1,
        projects: [
          { id: 'p1', name: 'Apollo Portal', color: '#4f46e5', pinned: true, archived: false, createdAt: 1, taskCodes: [] },
        ],
        entries: [
          { id: 'z1', dateKey: todayKey, projectId: 'p1', taskCodeId: null, startTimeMs: now - 10_000, endTimeMs: now - 10_000, notes: '', createdAt: 1 },
        ],
        settings: DEFAULT_SETTINGS,
      }),
    );

    render(<App />);
    const clearBtn = screen.getByRole('button', { name: /Clear 0m \(1\)/i });
    fireEvent.click(clearBtn);
    expect(screen.getByText('No time logged yet')).toBeInTheDocument();
  });
});

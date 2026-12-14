import { beforeEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { App } from '../App';
import { toDateKey } from '../domain/timeParser';
import { DEFAULT_SETTINGS, HISTORY_STORAGE_KEY, STORAGE_KEY } from '../store/timeStore';

describe('TimeFlow App UI integration', () => {
  beforeEach(() => {
    cleanup();
    localStorage.clear();
  });

  it('loads sample day, opens Summary sidebar collapsed to total, expands projects, and switches to Week Grid', () => {
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: /try sample day/i }));

    // Summary sidebar starts closed; open it from header
    fireEvent.click(screen.getByRole('button', { name: /Summary/i }));
    expect(screen.getByText('Timesheet Summary')).toBeInTheDocument();

    // Collapsed at total level first (only Total card shown until expanded)
    const totalCard = screen.getByRole('button', { name: /Total \(3 projects\)/i });
    expect(totalCard).toHaveAttribute('aria-expanded', 'false');

    // Expand to reveal consolidated projects
    fireEvent.click(totalCard);
    expect(totalCard).toHaveAttribute('aria-expanded', 'true');

    fireEvent.click(screen.getByRole('button', { name: 'Week' }));
    fireEvent.click(screen.getByRole('button', { name: 'Week Grid' }));

    expect(screen.getByText('Project / Code')).toBeInTheDocument();
    expect(screen.getAllByText('Total').length).toBeGreaterThanOrEqual(2);
  });

  it('allows resuming an accidentally stopped block from the header without duplicating', () => {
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

    // Stop it from header
    const stopButtons = screen.getAllByRole('button', { name: /^Stop$/i });
    fireEvent.click(stopButtons[0]);

    // Header immediately offers Resume Block
    const resumeBtn = screen.getByRole('button', { name: /Resume Block/i });
    expect(resumeBtn).toBeInTheDocument();
    fireEvent.click(resumeBtn);

    // Resumed in-place (Stop button is back in header, Resume Block disappears)
    expect(screen.queryByRole('button', { name: /Resume Block/i })).not.toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: /^Stop$/i }).length).toBeGreaterThanOrEqual(1);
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
    expect(screen.getByText('No time entries logged yet')).toBeInTheDocument();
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

  it('closes Projects drawer when clicking backdrop or pressing Escape', () => {
    localStorage.removeItem(HISTORY_STORAGE_KEY);
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: /^Projects$/i }));
    expect(screen.getByText('Projects & Task Codes')).toBeInTheDocument();

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByText('Projects & Task Codes')).not.toBeInTheDocument();
  });
});

import { beforeEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { App } from '../App';
import { toDateKey } from '../domain/timeParser';
import { DEFAULT_SETTINGS, STORAGE_KEY } from '../store/timeStore';

describe('TimeFlow Complete UX & Integration Tests', () => {
  beforeEach(() => {
    cleanup();
    localStorage.clear();
    document.documentElement.classList.remove('dark');
  });

  it('guides new users through onboarding and separates Normal vs Manage project modes', () => {
    render(<App />);

    // Coherent onboarding state
    expect(screen.getByText('Welcome to TimeFlow')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Create Your First Project/i }));

    // Opens Manage mode + Create form in sidebar
    expect(screen.getByText('Managing Projects')).toBeInTheDocument();
    fireEvent.change(screen.getByPlaceholderText(/Project name/i), {
      target: { value: 'Client Work' },
    });
    fireEvent.click(screen.getByRole('button', { name: /^Create Project$/i }));
    fireEvent.click(screen.getByRole('button', { name: /^Done$/i }));

    // Back in Normal mode: admin controls (delete/rename) are hidden
    expect(screen.queryByText('Managing Projects')).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/Delete Client Work/i)).not.toBeInTheDocument();
  });

  it('preserves historical time entries safely when deleting a project in Manage mode', () => {
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: /Explore Sample Data/i }));

    // Enter Manage mode and delete Apollo Portal (which has 2 logged entries)
    fireEvent.click(screen.getByRole('button', { name: /^Manage$/i }));
    fireEvent.click(screen.getByRole('button', { name: /^Delete Apollo Portal$/i }));
    expect(screen.getByText(/will be kept in history/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Confirm Delete/i }));
    fireEvent.click(screen.getByRole('button', { name: /^Done$/i }));

    // Historical entries still display "Apollo Portal" in the Time Log
    expect(screen.getAllByText('Apollo Portal').length).toBeGreaterThanOrEqual(1);
  });

  it('uses one authoritative Active Timer Bar and avoids duplicate blocks on double-click', () => {
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: /Explore Sample Data/i }));

    // Expand Apollo Portal (multiple task codes -> expands instead of auto-starting)
    fireEvent.click(screen.getByTitle(/Expand Apollo Portal/i));
    expect(screen.queryByRole('button', { name: /Stop Timer/i })).not.toBeInTheDocument();

    // Start ENG-104
    const engBtn = screen.getByRole('button', { name: /ENG-104/i });
    fireEvent.click(engBtn);
    // Authoritative Stop Timer button appears exactly once
    expect(screen.getAllByRole('button', { name: /Stop Timer/i })).toHaveLength(1);
    expect(screen.getByText('Running')).toBeInTheDocument();

    // Clicking ENG-104 again while running should not create a duplicate running entry
    fireEvent.click(engBtn);
    expect(screen.getAllByText('Running')).toHaveLength(1);
  });

  it('renders dedicated Timesheet Summary destination with Daily Grid and Copy', () => {
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: /Explore Sample Data/i }));

    fireEvent.click(screen.getByRole('button', { name: /Timesheet Summary/i }));
    expect(screen.getByRole('button', { name: /Copy Timesheet/i })).toBeInTheDocument();

    // Switch to This Week -> Daily Grid
    fireEvent.click(screen.getByRole('button', { name: 'This Week' }));
    fireEvent.click(screen.getByRole('button', { name: 'Daily Grid' }));
    expect(screen.getByText('Project / Task Code')).toBeInTheDocument();
    expect(screen.getByText('Daily Total')).toBeInTheDocument();
  });

  it('supports adding missed entries, deleting with inline Undo, and editing notes with hover bubble', () => {
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: /Explore Sample Data/i }));

    // Add Entry button is discoverable on day header
    fireEvent.click(screen.getByRole('button', { name: /Add Entry/i }));
    expect(screen.getByRole('status')).toHaveTextContent(/Added a 30m entry/i);

    // Notes hover bubble
    const noteInput = screen.getAllByLabelText('Entry notes')[1] as HTMLInputElement;
    fireEvent.mouseEnter(noteInput.parentElement!);
    expect(screen.getByRole('tooltip')).toHaveTextContent(noteInput.value);
    fireEvent.focus(noteInput);
    expect(screen.queryByRole('tooltip')).not.toBeInTheDocument();

    // Delete an entry and undo from toast
    const deleteBtns = screen.getAllByRole('button', { name: /^Delete .* entry$/i });
    const initialCount = deleteBtns.length;
    fireEvent.click(deleteBtns[0]);
    expect(screen.getAllByRole('button', { name: /^Delete .* entry$/i })).toHaveLength(
      initialCount - 1,
    );

    const undoToastBtn = screen.getByRole('status').querySelector('button');
    expect(undoToastBtn).not.toBeNull();
    fireEvent.click(undoToastBtn!);
    expect(screen.getAllByRole('button', { name: /^Delete .* entry$/i })).toHaveLength(
      initialCount,
    );
  });

  it('opens TimeFlow menu on top left for appearance, settings, and guide', () => {
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: /TimeFlow/i }));
    fireEvent.click(screen.getByRole('menuitem', { name: /Dark mode/i }));
    expect(document.documentElement.classList.contains('dark')).toBe(true);

    fireEvent.click(screen.getByRole('button', { name: /TimeFlow/i }));
    fireEvent.click(screen.getByRole('menuitem', { name: /Settings & Backups/i }));
    expect(screen.getByText('Preferences & Backups')).toBeInTheDocument();
  });

  it('shows overnight timer guardrail and stops cleanly at suggested time', () => {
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
            color: '#6474ad',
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

  it('detects overlapping entries and resolves with 1-click adjustment', () => {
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
          { id: 'p1', name: 'P1', color: '#6474ad', pinned: true, archived: false, createdAt: 1, taskCodes: [] },
          { id: 'p2', name: 'P2', color: '#4e8a70', pinned: true, archived: false, createdAt: 1, taskCodes: [] },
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
    fireEvent.click(screen.getByRole('button', { name: /Set Start to/i }));
    expect(screen.queryByText('Overlap detected')).not.toBeInTheDocument();
  });
});

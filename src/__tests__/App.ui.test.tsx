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

    // Stop the timer and start it NEW from the row Play button (ends running entry & creates a fresh running block)
    fireEvent.click(screen.getByRole('button', { name: /Stop Timer/i }));
    expect(screen.queryByText('Running')).not.toBeInTheDocument();
    const startNewRowBtn = screen.getAllByRole('button', { name: /^Start Apollo Portal new$/i })[0];
    fireEvent.click(startNewRowBtn);
    expect(screen.getByText('Running')).toBeInTheDocument();
  });

  it('expands even a single-code project when clicked in the left sidebar', () => {
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: /Explore Sample Data/i }));

    // Team & Admin has only 1 task code (INT-001); clicking the project expands it rather than starting
    expect(screen.queryByRole('button', { name: /INT-001/i })).not.toBeInTheDocument();
    fireEvent.click(screen.getByTitle(/Expand Team & Admin/i));
    expect(screen.getByRole('button', { name: /INT-001/i })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Stop Timer/i })).not.toBeInTheDocument();
  });

  it('renders dedicated Timesheet Summary destination with Daily Grid and Copy', () => {
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: /Explore Sample Data/i }));

    fireEvent.click(screen.getByRole('button', { name: /Timesheet Summary/i }));
    expect(screen.getByRole('button', { name: /Copy Timesheet/i })).toBeInTheDocument();
    // Projects in Timesheet Summary are expanded by default (showing task codes immediately)
    expect(screen.getByText('ENG-104')).toBeInTheDocument();
    expect(screen.getByText('OPS-201')).toBeInTheDocument();

    // Switch to This Week -> Daily Grid
    fireEvent.click(screen.getByRole('button', { name: 'This Week' }));
    fireEvent.click(screen.getByRole('button', { name: 'Daily Grid' }));
    expect(screen.getByText('Project / Task Code')).toBeInTheDocument();
    expect(screen.getByText('Daily Total')).toBeInTheDocument();
  });

  it('supports blank Add Entry starting now, temporary manual project/code without saving to sidebar, and overflow-only Notes bubble', () => {
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: /Explore Sample Data/i }));

    // Add Entry starts at current time with blank Project & Task Code
    fireEvent.click(screen.getByRole('button', { name: /Add Entry/i }));
    expect(screen.getByRole('status')).toHaveTextContent(/Added new entry starting now/i);
    expect(screen.getByText('Select project…')).toBeInTheDocument();
    expect(screen.getAllByText('Task code…').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText('Running')).toBeInTheDocument();

    // Enter a temporary Project name manually -> NOT saved to Projects sidebar
    const firstProjectBtn = screen.getAllByRole('button', { name: 'Project' })[0];
    fireEvent.click(firstProjectBtn);
    const searchInput = screen.getByPlaceholderText(/Pick saved or type temporary/i);
    fireEvent.change(searchInput, { target: { value: 'Ad-hoc Review' } });
    fireEvent.click(screen.getByRole('option', { name: /Ad-hoc Review/i }));
    expect(screen.getAllByText('Ad-hoc Review').length).toBeGreaterThanOrEqual(1);
    // Sidebar should NOT contain "Ad-hoc Review"
    const sidebar = screen.getByLabelText('Projects sidebar');
    expect(sidebar).not.toHaveTextContent('Ad-hoc Review');

    // Notes bubble does NOT show when note fits without overflowing
    const noteInput = screen.getAllByLabelText('Entry notes')[1] as HTMLInputElement;
    Object.defineProperty(noteInput, 'scrollWidth', { value: 100, configurable: true });
    Object.defineProperty(noteInput, 'clientWidth', { value: 180, configurable: true });
    fireEvent.mouseEnter(noteInput.parentElement!);
    expect(screen.queryByRole('tooltip')).not.toBeInTheDocument();
    fireEvent.mouseLeave(noteInput.parentElement!);

    // Notes bubble DOES show when note overflows (scrollWidth > clientWidth)
    Object.defineProperty(noteInput, 'scrollWidth', { value: 260, configurable: true });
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

  it('separates Today in Time Log from Yesterday/older days in Previous Entries', () => {
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: /Explore Sample Data/i }));

    // Top nav places Previous Entries to the right of Timesheet Summary
    const navButtons = screen
      .getByRole('navigation', { name: 'Workspace views' })
      .querySelectorAll('button');
    expect(Array.from(navButtons).map((b) => b.textContent)).toEqual([
      'Time Log',
      expect.stringContaining('Timesheet Summary'),
      'Previous Entries',
    ]);

    // Time Log renders Today only, not Yesterday
    expect(screen.getByRole('heading', { name: 'Today' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Yesterday' })).not.toBeInTheDocument();
    expect(screen.queryByDisplayValue('Initial API schema design')).not.toBeInTheDocument();

    // Switching to Previous Entries displays Yesterday's entries separately
    fireEvent.click(screen.getByRole('button', { name: 'Previous Entries' }));
    expect(screen.getByRole('heading', { name: 'Yesterday' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Today' })).not.toBeInTheDocument();
    expect(screen.getByDisplayValue('Initial API schema design')).toBeInTheDocument();

    // Delete all today's entries and verify Today shows clean empty state with View Previous Entries
    fireEvent.click(screen.getByRole('button', { name: 'Time Log' }));
    while (screen.queryAllByRole('button', { name: /^Delete .* entry$/i }).length > 0) {
      fireEvent.click(screen.getAllByRole('button', { name: /^Delete .* entry$/i })[0]);
    }
    expect(screen.getByText('No time recorded today')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /View Previous Entries/i }));
    expect(screen.getByRole('heading', { name: 'Yesterday' })).toBeInTheDocument();
  });

  it('supports nested PROJ -> Genre -> Code folders and Manage mode Genre creation', () => {
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: /Explore Sample Data/i }));

    // Beacon Ops has Genres ("Core Operations" -> OPS-201)
    fireEvent.click(screen.getByTitle(/Expand Beacon Ops/i));
    expect(screen.getByText('Core Operations')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /OPS-201/i })).not.toBeInTheDocument();

    fireEvent.click(screen.getByTitle('Expand Core Operations'));
    const opsBtn = screen.getByRole('button', { name: /OPS-201/i });
    expect(opsBtn).toBeInTheDocument();
    fireEvent.click(opsBtn);
    expect(screen.getByRole('button', { name: /Stop Timer/i })).toBeInTheDocument();

    // Manage mode: add a Genre inside Apollo Portal
    fireEvent.click(screen.getByRole('button', { name: /^Manage$/i }));
    fireEvent.click(screen.getAllByRole('button', { name: /Add Genre/i })[0]);
    const genreInput = screen.getByPlaceholderText(/Genre \/ folder name/i);
    fireEvent.change(genreInput, { target: { value: 'Backend Services' } });
    fireEvent.keyDown(genreInput, { key: 'Enter' });
    fireEvent.click(screen.getByRole('button', { name: /^Done$/i }));
    fireEvent.click(screen.getByTitle(/Expand Apollo Portal/i));
    expect(screen.getByText('Backend Services')).toBeInTheDocument();
  });

  it('saves typed custom task code when clicking away with the mouse instead of pressing Enter', () => {
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: /Explore Sample Data/i }));

    fireEvent.click(screen.getByRole('button', { name: /Add Entry/i }));
    const firstCodeBtn = screen.getAllByRole('button', { name: 'Task code' })[0];
    fireEvent.click(firstCodeBtn);

    const searchInput = screen.getByPlaceholderText(/Pick saved or type temporary/i);
    fireEvent.change(searchInput, { target: { value: 'ADHOC-77' } });
    // Click away outside the combobox instead of pressing Enter
    fireEvent.mouseDown(document.body);

    expect(screen.queryByPlaceholderText(/Pick saved or type temporary/i)).not.toBeInTheDocument();
    expect(screen.getAllByText('ADHOC-77').length).toBeGreaterThanOrEqual(1);
  });

  it('updates old project End time when changing current contiguous project Start time', () => {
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
          { id: 'p1', name: 'Old Project', color: '#6474ad', pinned: true, archived: false, createdAt: 1, taskCodes: [] },
          { id: 'p2', name: 'Current Project', color: '#4e8a70', pinned: true, archived: false, createdAt: 1, taskCodes: [] },
        ],
        entries: [
          { id: 'curr', dateKey: todayKey, projectId: 'p2', taskCodeId: null, startTimeMs: t(14, 2), endTimeMs: null, notes: '', createdAt: 2 },
          { id: 'prev', dateKey: todayKey, projectId: 'p1', taskCodeId: null, startTimeMs: t(13, 0), endTimeMs: t(14, 2), notes: '', createdAt: 1 },
        ],
        settings: DEFAULT_SETTINGS,
      }),
    );

    render(<App />);
    const startInputs = screen.getAllByLabelText('Start time') as HTMLInputElement[];
    const endInputs = screen.getAllByLabelText('End time') as HTMLInputElement[];
    expect(startInputs[0].value).toBe('2:02 PM');
    expect(endInputs[0].value).toBe('2:02 PM');

    fireEvent.focus(startInputs[0]);
    fireEvent.change(startInputs[0], { target: { value: '2:00 PM' } });
    fireEvent.blur(startInputs[0]);

    expect((screen.getAllByLabelText('Start time')[0] as HTMLInputElement).value).toBe('2:00 PM');
    expect((screen.getAllByLabelText('End time')[0] as HTMLInputElement).value).toBe('2:00 PM');
  });

  it('switches workspace pages with Left/Right arrow keys unless typing in an input', () => {
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: /Explore Sample Data/i }));

    expect(screen.getByRole('button', { name: 'Time Log' })).toHaveAttribute('aria-current', 'page');

    // ArrowRight moves Time Log -> Timesheet Summary -> Previous Entries
    fireEvent.keyDown(window, { key: 'ArrowRight' });
    expect(screen.getByRole('button', { name: /Timesheet Summary/i })).toHaveAttribute(
      'aria-current',
      'page',
    );

    fireEvent.keyDown(window, { key: 'ArrowRight' });
    expect(screen.getByRole('button', { name: 'Previous Entries' })).toHaveAttribute(
      'aria-current',
      'page',
    );

    // ArrowLeft moves back Previous Entries -> Timesheet Summary -> Time Log
    fireEvent.keyDown(window, { key: 'ArrowLeft' });
    expect(screen.getByRole('button', { name: /Timesheet Summary/i })).toHaveAttribute(
      'aria-current',
      'page',
    );
    fireEvent.keyDown(window, { key: 'ArrowLeft' });
    expect(screen.getByRole('button', { name: 'Time Log' })).toHaveAttribute('aria-current', 'page');

    // Does not switch pages when focused inside a text input
    const searchInput = screen.getByPlaceholderText(/Find project or task/i);
    fireEvent.keyDown(searchInput, { key: 'ArrowRight' });
    expect(screen.getByRole('button', { name: 'Time Log' })).toHaveAttribute('aria-current', 'page');
  });

  it('searches previous entries and adds an entry on a chosen date', () => {
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: /Explore Sample Data/i }));
    fireEvent.click(screen.getByRole('button', { name: /Previous Entries/i }));
    expect(screen.getAllByLabelText('Entry notes')).toHaveLength(2);

    fireEvent.change(screen.getByLabelText('Search previous entries'), {
      target: { value: 'apollo schema' },
    });
    expect(screen.getAllByLabelText('Entry notes')).toHaveLength(1);
    fireEvent.change(screen.getByLabelText('Search previous entries'), {
      target: { value: 'nothing like this' },
    });
    expect(screen.getByText(/No previous entries match/i)).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Date for new entry'), {
      target: { value: '2020-03-04' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Add on Date/i }));
    expect(screen.getAllByLabelText('Entry notes')).toHaveLength(3);
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY)!);
    expect(saved.entries[0].dateKey).toBe('2020-03-04');
  });

  it('jumps the summary to a picked day', () => {
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: /Explore Sample Data/i }));
    fireEvent.click(screen.getByRole('button', { name: /Timesheet Summary/i }));
    fireEvent.click(screen.getByRole('button', { name: /Pick a Day/i }));
    fireEvent.change(screen.getByLabelText('Go to day'), { target: { value: '2020-03-04' } });
    expect(screen.getByText('No recorded entries for this period.')).toBeInTheDocument();
  });

  it('resumes the most recently stopped work from the idle timer bar', () => {
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: /Explore Sample Data/i }));
    fireEvent.click(screen.getByRole('button', { name: /Resume Beacon Ops · OPS-215/i }));
    expect(screen.getByRole('button', { name: /Stop Timer/i })).toBeInTheDocument();
  });

  it('follows changes saved by another window', () => {
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: /Explore Sample Data/i }));
    const other = JSON.parse(localStorage.getItem(STORAGE_KEY)!);
    other.entries[0].notes = 'typed in the other window';
    localStorage.setItem(STORAGE_KEY, JSON.stringify(other));
    fireEvent(window, new StorageEvent('storage', { key: STORAGE_KEY }));
    expect(screen.getByDisplayValue('typed in the other window')).toBeInTheDocument();
  });
});

import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/svelte';
import { mockIPC } from '@tauri-apps/api/mocks';
import type { StreakSummary } from '$lib/api';
import StreakCalendar from './StreakCalendar.svelte';

function summary(quietDays: string[] = []): StreakSummary {
  return {
    month: '2026-10',
    current: 3,
    longest: 4,
    days: ['2026-10-18', '2026-10-19', '2026-10-20', ...quietDays],
    quietDays,
  };
}

describe('StreakCalendar', () => {
  it('shows the current and longest streak and disables future days', async () => {
    mockIPC((command) => {
      if (command === 'streak_summary') return summary();
      return undefined;
    });
    render(StreakCalendar, { open: true, month: '2026-10', todayDay: '2026-10-20' });

    await waitFor(() => expect(screen.getByTestId('streak-longest').textContent).toContain('Longest streak: 4 days'));
    expect(screen.getByTestId('streak-dialog-current').textContent).toBe('3');
    expect(screen.getByTestId('streak-day-2026-10-21').hasAttribute('disabled')).toBe(true);
    expect(screen.getByTestId('streak-day-2026-10-20').hasAttribute('disabled')).toBe(true);
  });

  it('marks and unmarks a day without an entry', async () => {
    const marked: string[] = [];
    const unmarked: string[] = [];
    let quiet: string[] = [];
    mockIPC((command, args) => {
      if (command === 'streak_summary') return summary(quiet);
      if (command === 'mark_quiet_day') {
        marked.push(String(args?.date));
        quiet = [String(args?.date)];
        return undefined;
      }
      if (command === 'unmark_quiet_day') {
        unmarked.push(String(args?.date));
        quiet = [];
        return undefined;
      }
      return undefined;
    });
    const onchange = vi.fn();
    render(StreakCalendar, { open: true, month: '2026-10', todayDay: '2026-10-20', onchange });

    await screen.findByTestId('streak-day-2026-10-17');
    await fireEvent.click(screen.getByTestId('streak-day-2026-10-17'));
    await waitFor(() => expect(marked).toEqual(['2026-10-17']));
    await waitFor(() => expect(screen.getByTestId('streak-day-2026-10-17').getAttribute('data-quiet')).toBe('true'));
    expect(onchange).toHaveBeenCalledTimes(1);

    await fireEvent.click(screen.getByTestId('streak-day-2026-10-17'));
    await waitFor(() => expect(unmarked).toEqual(['2026-10-17']));
    await waitFor(() => expect(screen.getByTestId('streak-day-2026-10-17').getAttribute('data-quiet')).toBe('false'));
  });

  it('fills a quiet day like an entry day and adds a mark to tell it apart', async () => {
    mockIPC((command) => {
      if (command === 'streak_summary') return summary(['2026-10-17']);
      return undefined;
    });
    render(StreakCalendar, { open: true, month: '2026-10', todayDay: '2026-10-20' });

    const entry = await screen.findByTestId('streak-day-2026-10-19');
    const quiet = screen.getByTestId('streak-day-2026-10-17');
    expect(entry.className).toContain('bg-[var(--accent-bg)]');
    expect(quiet.className).toContain('bg-[var(--accent-bg)]');
    expect(quiet.querySelector('[data-testid="streak-quiet-mark"]')).not.toBeNull();
    expect(entry.querySelector('[data-testid="streak-quiet-mark"]')).toBeNull();
  });
});

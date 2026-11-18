import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/svelte';
import { mockIPC } from '@tauri-apps/api/mocks';
import type { Entry, MonthSummary, Pots, StreakSummary, TithingSummary } from '$lib/api';
import Overview from './Overview.svelte';

function summary(overrides: Partial<MonthSummary> = {}): MonthSummary {
  return {
    month: new Date().toISOString().slice(0, 7),
    entryCount: 4,
    spentCents: 12_500,
    receivedCents: 0,
    savedCents: 2_000,
    burnedCents: 0,
    fromSavingsCents: 0,
    wantCents: 5_000,
    surpriseCents: 2_500,
    previousSpentCents: 10_000,
    wantSharePercent: 40,
    surpriseSharePercent: 20,
    topSurpriseCategory: 'Repairs',
    changePercent: 25,
    daily: [
      { day: 1, cumulativeCents: 5_000 },
      { day: 2, cumulativeCents: 12_500 },
    ],
    previousDaily: [{ day: 1, cumulativeCents: 10_000 }],
    envelopes: [
      { envelope: 'need', cents: 5_000 },
      { envelope: 'want', cents: 5_000 },
      { envelope: 'saving', cents: 2_000 },
      { envelope: 'surprise', cents: 500 },
    ],
    topCategories: [
      { name: 'Coffee', icon: 'coffee', cents: 5_000 },
      { name: 'Groceries', icon: 'shopping-cart', cents: 5_000 },
    ],
    ...overrides,
  };
}

function tithing(): TithingSummary {
  return {
    categoryName: 'Tithing',
    incomeCents: 1_000_000,
    tithedCents: 80_000,
    percentTenths: 80,
    remainingCents: 20_000,
    reached: false,
  };
}

function streak(current = 3): StreakSummary {
  const month = new Date().toISOString().slice(0, 7);
  return {
    month,
    current,
    longest: Math.max(current, 4),
    days: [`${month}-18`, `${month}-19`, `${month}-20`],
    quietDays: [],
  };
}

function entry(id: number, note: string): Entry {
  return {
    id,
    date: '2026-10-19',
    kind: 'spent',
    envelope: 'need',
    categoryId: 1,
    categoryName: 'Groceries',
    icon: 'shopping-cart',
    amountCents: 1_000 + id,
    note,
    fromSavings: false,
    wishId: null,
  };
}

function backend(
  monthSummary: MonthSummary,
  entries: Entry[],
  tithingSummary: TithingSummary | null = tithing(),
  pots: Pots = { generalCents: 60_000, wishFundCents: 40_000 },
) {
  mockIPC((command) => {
    if (command === 'month_summary') return monthSummary;
    if (command === 'tithing_summary') return tithingSummary;
    if (command === 'streak_summary') return streak();
    if (command === 'savings_summary') return pots;
    if (command === 'list_entries') return entries;
    if (command === 'list_wishes') return [];
    return undefined;
  });
}

beforeEach(() => {
  vi.useRealTimers();
});

describe('Overview', () => {
  it('shows the totals, the top categories and the five newest entries', async () => {
    backend(summary(), Array.from({ length: 6 }, (_, index) => entry(index + 1, `Entry ${index + 1}`)));
    const onnavigate = vi.fn();
    render(Overview, { onnavigate });

    await waitFor(() => expect(screen.getByTestId('chart-total').textContent).toBe('R125.00'));
    expect(screen.getByTestId('donut-total').textContent).toBe('R125.00');
    expect(screen.getByTestId('carousel').getAttribute('data-slide')).toBe('spent');
    expect(screen.getByTestId('carousel-headline').textContent).toBe('R125.00');
    expect(screen.getByTestId('tithing-percent').textContent).toBe('8.0%');
    expect(screen.getByTestId('tithing-remaining').textContent).toContain('R200.00 to reach 10%');

    const categories = screen.getAllByTestId('top-categories')[0].querySelectorAll('li');
    expect([...categories].map((item) => item.textContent?.trim())).toEqual(['Coffee R50.00', 'Groceries R50.00']);

    const rows = screen.getAllByTestId('recent-entry');
    expect(rows).toHaveLength(5);
    expect(rows[0].textContent).toContain('Entry 1');
    expect(rows[4].textContent).toContain('Entry 5');

    await fireEvent.click(screen.getByTestId('view-all-entries'));
    expect(onnavigate).toHaveBeenCalledWith('entries');
  });

  it('the header reads Home, the month, Add entry, then the icons', async () => {
    backend(summary(), []);
    render(Overview, { onnavigate: () => {} });

    const header = screen.getByTestId('home-header');
    const order = [
      header.querySelector('h1'),
      screen.getByTestId('overview-month'),
      screen.getByTestId('overview-add-entry'),
      screen.getByTestId('overview-streak'),
      screen.getByTestId('theme-toggle'),
      screen.getByTestId('profile-menu'),
    ] as Element[];
    for (let index = 0; index < order.length - 1; index += 1) {
      expect(order[index].compareDocumentPosition(order[index + 1]) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    }
    expect(header.querySelector('h1')?.textContent).toBe('Home');
  });

  it('shows the empty-month slide when nothing is logged', async () => {
    backend(summary({ entryCount: 0, spentCents: 0, topCategories: [], envelopes: [] }), []);
    render(Overview, { onnavigate: () => {} });

    await waitFor(() => expect(screen.getByTestId('carousel').getAttribute('data-slide')).toBe('empty'));
    expect(screen.getByTestId('carousel').textContent).toContain('Nothing logged for');
    expect(screen.getByTestId('recent-empty')).toBeTruthy();
    expect(screen.getByTestId('chart-total').textContent).toBe('R0.00');
  });

  it('hides the tithing block when the category is archived', async () => {
    backend(summary(), [], null);
    render(Overview, { onnavigate: () => {} });

    await screen.findByTestId('chart-total');
    expect(screen.queryByTestId('tithing-block')).toBeNull();
  });

  it('reloads when the page is opened again', async () => {
    let current = summary({ entryCount: 0, spentCents: 0, envelopes: [], topCategories: [] });
    mockIPC((command) => {
      if (command === 'month_summary') return current;
      if (command === 'tithing_summary') return null;
      if (command === 'streak_summary') return streak(0);
      if (command === 'savings_summary') return { generalCents: 0, wishFundCents: 0 };
      if (command === 'list_entries') return [];
      if (command === 'list_wishes') return [];
      return undefined;
    });
    const { rerender } = render(Overview, { onnavigate: () => {}, visit: 0 });
    await waitFor(() => expect(screen.getByTestId('chart-total').textContent).toBe('R0.00'));

    current = summary();
    await rerender({ onnavigate: () => {}, visit: 1 });
    await waitFor(() => expect(screen.getByTestId('chart-total').textContent).toBe('R125.00'));
  });

  it('moves between months and disables the next arrow on the current month', async () => {
    backend(summary(), []);
    render(Overview, { onnavigate: () => {} });

    await screen.findByTestId('overview-month');
    expect(screen.getByTestId('overview-next-month').hasAttribute('disabled')).toBe(true);

    await fireEvent.click(screen.getByTestId('overview-previous-month'));
    await waitFor(() => expect(screen.getByTestId('overview-next-month').hasAttribute('disabled')).toBe(false));
  });

  it('shows the streak count and opens its calendar', async () => {
    backend(summary(), []);
    render(Overview, { onnavigate: () => {} });

    await waitFor(() => expect(screen.getByTestId('streak-count').textContent).toBe('3'));
    await fireEvent.click(screen.getByTestId('overview-streak'));

    await screen.findByTestId('streak-dialog');
    expect(screen.getByTestId('streak-longest').textContent).toContain('Longest streak: 4 days');
  });

  it('offers Add your name until a profile is set', async () => {
    backend(summary(), []);
    const onopensettings = vi.fn();
    render(Overview, { onnavigate: () => {}, onopensettings });

    await fireEvent.click(await screen.findByTestId('profile-menu'));
    const button = await screen.findByTestId('profile-edit');
    expect(button.textContent?.trim()).toBe('Add your name');
    await fireEvent.click(button);
    expect(onopensettings).toHaveBeenCalledWith('profile');
  });
});

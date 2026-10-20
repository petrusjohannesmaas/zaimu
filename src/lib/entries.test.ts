import { describe, expect, it } from 'vitest';
import type { Category, Entry } from './api';
import {
  NO_FILTERS,
  addMonths,
  categoriesFor,
  defaultEnvelope,
  filterEntries,
  groupByDay,
  isCurrentMonth,
  monthName,
  monthOf,
} from './entries';

let nextId = 1;

function entry(partial: Partial<Entry>): Entry {
  return {
    id: nextId++,
    date: '2026-10-19',
    kind: 'spent',
    envelope: 'need',
    categoryId: 1,
    categoryName: 'Groceries',
    icon: 'shopping-cart',
    amountCents: 1000,
    note: '',
    fromSavings: false,
    wishId: null,
    ...partial,
  };
}

function category(partial: Partial<Category>): Category {
  return {
    id: 1,
    name: 'Groceries',
    kind: 'spending',
    defaultEnvelope: 'need',
    icon: 'shopping-cart',
    position: 1,
    archived: false,
    isTithing: false,
    ...partial,
  };
}

describe('month maths', () => {
  it('reads the month of a day', () => {
    expect(monthOf('2026-10-19')).toBe('2026-10');
  });

  it('moves across a year boundary', () => {
    expect(addMonths('2026-01', -1)).toBe('2025-12');
    expect(addMonths('2026-12', 1)).toBe('2027-01');
  });

  it('names a month', () => {
    expect(monthName('2026-10')).toBe('October 2026');
  });

  it('knows the current month', () => {
    expect(isCurrentMonth('2026-10', '2026-10-19')).toBe(true);
    expect(isCurrentMonth('2026-09', '2026-10-19')).toBe(false);
  });
});

describe('groupByDay', () => {
  it('groups by day, newest first, and totals the spending', () => {
    const groups = groupByDay([
      entry({ date: '2026-10-19', amountCents: 4550 }),
      entry({ date: '2026-10-19', amountCents: 1000, categoryName: 'Coffee' }),
      entry({ date: '2026-10-18', amountCents: 20000, categoryName: 'Home' }),
    ]);

    expect(groups.map((group) => group.date)).toEqual(['2026-10-19', '2026-10-18']);
    expect(groups[0].totalCents).toBe(5550);
    expect(groups[0].isReceived).toBe(false);
    expect(groups[0].entries).toHaveLength(2);
    expect(groups[1].totalCents).toBe(20000);
  });

  it('shows a day of income with a plus', () => {
    const groups = groupByDay([entry({ kind: 'received', envelope: null, amountCents: 500000 })]);
    expect(groups[0].totalCents).toBe(500000);
    expect(groups[0].isReceived).toBe(true);
  });
});

describe('filterEntries', () => {
  const groceries = entry({ note: 'Groceries for the week', envelope: 'need', categoryId: 1 });
  const coffee = entry({ note: 'Flat white', envelope: 'want', categoryId: 8, categoryName: 'Coffee' });

  it('narrows by envelope', () => {
    const shown = filterEntries([groceries, coffee], { ...NO_FILTERS, envelope: 'want' });
    expect(shown.map((item) => item.id)).toEqual([coffee.id]);
  });

  it('narrows by category', () => {
    const shown = filterEntries([groceries, coffee], { ...NO_FILTERS, categoryId: 1 });
    expect(shown.map((item) => item.id)).toEqual([groceries.id]);
  });

  it('matches notes without case', () => {
    const shown = filterEntries([groceries, coffee], { ...NO_FILTERS, search: 'WEEK' });
    expect(shown.map((item) => item.id)).toEqual([groceries.id]);
  });

  it('keeps everything with no filters', () => {
    expect(filterEntries([groceries, coffee], NO_FILTERS)).toHaveLength(2);
  });
});

describe('categories', () => {
  it('takes the default envelope of a category', () => {
    expect(defaultEnvelope(category({}))).toBe('need');
    expect(defaultEnvelope(category({ defaultEnvelope: 'want' }))).toBe('want');
    expect(defaultEnvelope(undefined)).toBeNull();
  });

  it('offers the right kind, without archived categories', () => {
    const groceries = category({ id: 1 });
    const salary = category({ id: 16, name: 'Salary', kind: 'income', defaultEnvelope: null });
    const old = category({ id: 2, name: 'Old', archived: true });
    const all = [groceries, salary, old];

    expect(categoriesFor(all, 'spent').map((item) => item.id)).toEqual([1]);
    expect(categoriesFor(all, 'received').map((item) => item.id)).toEqual([16]);
  });
});

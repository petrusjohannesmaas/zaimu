// Helpers for the Entries page. The Rust side owns the rules; these shape the
// list that is shown and keep the page's logic testable without a window.
import type { Category, Entry, EntryKind, Envelope } from './api';

export const ENVELOPES: { id: Envelope; name: string }[] = [
  { id: 'need', name: 'Need' },
  { id: 'want', name: 'Want' },
  { id: 'saving', name: 'Saving' },
  { id: 'surprise', name: 'Surprise' },
];

/** The envelopes money taken from savings can go into. Saving is left out so it counts as spending. */
export const SPENDING_ENVELOPES = ENVELOPES.filter((item) => item.id !== 'saving');

export const MAX_AMOUNT_CENTS = 10_000_000_00;
export const MAX_NOTE_LENGTH = 280;

/** The `YYYY-MM` month a day belongs to. */
export function monthOf(day: string): string {
  return day.slice(0, 7);
}

/** Moves a `YYYY-MM` month by whole months. */
export function addMonths(month: string, delta: number): string {
  const [year, number] = month.split('-').map(Number);
  const date = new Date(Date.UTC(year, number - 1 + delta, 1));
  return date.toISOString().slice(0, 7);
}

const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

/** "2026-10" as "October 2026". */
export function monthName(month: string): string {
  const [year, number] = month.split('-').map(Number);
  return `${MONTHS[number - 1]} ${year}`;
}

export function isCurrentMonth(month: string, today: string): boolean {
  return month === monthOf(today);
}

export type DayGroup = {
  date: string;
  entries: Entry[];
  /** What the day's total line shows: the money out. */
  totalCents: number;
  /** True when the total is income, shown with a leading plus. */
  isReceived: boolean;
};

/** Groups entries (newest first, as Rust returns them) under their day. */
export function groupByDay(entries: Entry[]): DayGroup[] {
  const groups: DayGroup[] = [];
  for (const entry of entries) {
    let group = groups.at(-1);
    if (!group || group.date !== entry.date) {
      group = { date: entry.date, entries: [], totalCents: 0, isReceived: false };
      groups.push(group);
    }
    group.entries.push(entry);
  }
  for (const group of groups) {
    const spent = group.entries
      .filter((entry) => entry.kind === 'spent')
      .reduce((sum, entry) => sum + entry.amountCents, 0);
    const received = group.entries
      .filter((entry) => entry.kind === 'received')
      .reduce((sum, entry) => sum + entry.amountCents, 0);
    group.totalCents = spent > 0 ? spent : received;
    group.isReceived = spent === 0 && received > 0;
  }
  return groups;
}

export type EntryFilters = {
  envelope: Envelope | 'all';
  categoryId: number | 'all';
  search: string;
};

export const NO_FILTERS: EntryFilters = { envelope: 'all', categoryId: 'all', search: '' };

/** Narrows a month's list. Search matches the note, without case. */
export function filterEntries(entries: Entry[], filters: EntryFilters): Entry[] {
  const search = filters.search.trim().toLowerCase();
  return entries.filter((entry) => {
    if (filters.envelope !== 'all' && entry.envelope !== filters.envelope) return false;
    if (filters.categoryId !== 'all' && entry.categoryId !== filters.categoryId) return false;
    if (search && !entry.note.toLowerCase().includes(search)) return false;
    return true;
  });
}

/** The envelope a category starts an entry with. */
export function defaultEnvelope(category: Category | undefined): Envelope | null {
  return category?.defaultEnvelope ?? null;
}

/** The category kinds an entry kind may use. */
export function categoriesFor(categories: Category[], kind: EntryKind): Category[] {
  const wanted = kind === 'spent' ? 'spending' : 'income';
  return categories.filter((category) => category.kind === wanted && !category.archived);
}

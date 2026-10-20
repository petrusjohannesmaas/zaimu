// One typed function per backend command. Amounts cross the boundary as
// integer cents and dates as local ISO days.
import { call } from './platform';

export type EntryKind = 'spent' | 'received';
export type Envelope = 'need' | 'want' | 'saving' | 'surprise';
export type CategoryKind = 'spending' | 'income';

export type Category = {
  id: number;
  name: string;
  kind: CategoryKind;
  defaultEnvelope: Envelope | null;
  icon: string;
  position: number;
  archived: boolean;
  isTithing: boolean;
  entryCount: number;
};

export type CategoryInput = {
  name: string;
  kind: CategoryKind;
  defaultEnvelope: Envelope | null;
  icon: string;
};

export type Entry = {
  id: number;
  date: string;
  kind: EntryKind;
  envelope: Envelope | null;
  categoryId: number;
  categoryName: string;
  icon: string;
  amountCents: number;
  note: string;
};

export type EntryInput = {
  date: string;
  kind: EntryKind;
  envelope: Envelope | null;
  categoryId: number;
  amountCents: number;
  note: string;
};

export type DayTotal = {
  day: number;
  cumulativeCents: number;
};

export type EnvelopeTotal = {
  envelope: Envelope;
  cents: number;
};

export type CategoryTotal = {
  name: string;
  icon: string;
  cents: number;
};

export type TithingSummary = {
  categoryName: string;
  incomeCents: number;
  tithedCents: number;
  percentTenths: number;
  remainingCents: number;
  reached: boolean;
};

export type MonthSummary = {
  month: string;
  entryCount: number;
  spentCents: number;
  receivedCents: number;
  savedCents: number;
  wantCents: number;
  surpriseCents: number;
  previousSpentCents: number;
  wantSharePercent: number | null;
  surpriseSharePercent: number | null;
  topSurpriseCategory: string | null;
  changePercent: number | null;
  daily: DayTotal[];
  previousDaily: DayTotal[];
  envelopes: EnvelopeTotal[];
  topCategories: CategoryTotal[];
};

export const api = {
  listEntries: (month: string) => call<Entry[]>('list_entries', { month }),
  addEntry: (input: EntryInput) => call<number>('add_entry', { input }),
  updateEntry: (id: number, input: EntryInput) => call<void>('update_entry', { id, input }),
  deleteEntry: (id: number) => call<void>('delete_entry', { id }),
  monthSummary: (month: string) => call<MonthSummary>('month_summary', { month }),
  tithingSummary: () => call<TithingSummary | null>('tithing_summary'),
  listCategories: () => call<Category[]>('list_categories'),
  addCategory: (input: CategoryInput) => call<number>('add_category', { input }),
  updateCategory: (id: number, input: CategoryInput) => call<void>('update_category', { id, input }),
  reorderCategories: (kind: CategoryKind, ids: number[]) => call<void>('reorder_categories', { kind, ids }),
  archiveCategory: (id: number, archived: boolean) => call<void>('archive_category', { id, archived }),
  deleteCategory: (id: number) => call<void>('delete_category', { id }),
};

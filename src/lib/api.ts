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

export const api = {
  listEntries: (month: string) => call<Entry[]>('list_entries', { month }),
  addEntry: (input: EntryInput) => call<number>('add_entry', { input }),
  updateEntry: (id: number, input: EntryInput) => call<void>('update_entry', { id, input }),
  deleteEntry: (id: number) => call<void>('delete_entry', { id }),
  listCategories: () => call<Category[]>('list_categories'),
};

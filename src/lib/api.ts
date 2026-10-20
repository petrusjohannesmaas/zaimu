// One typed function per backend command. Amounts cross the boundary as
// integer cents and dates as local ISO days.
import { call } from './platform';
import type { Crop } from './crop';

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
  fromSavings: boolean;
  wishId: number | null;
};

export type EntryResult = {
  id: number;
  readyWishes: WishRef[];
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
  burnedCents: number;
  fromSavingsCents: number;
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

export type StreakSummary = {
  month: string;
  current: number;
  longest: number;
  days: string[];
  quietDays: string[];
};

export type Reflection = {
  month: string;
  text: string;
};

export type ExportScope = 'month' | 'all';

export type Pots = {
  generalCents: number;
  wishFundCents: number;
};

export type WishRef = {
  id: number;
  title: string;
};

export type Wish = {
  id: number;
  title: string;
  priceCents: number;
  url: string;
  note: string;
  position: number;
  createdOn: string;
  image: string | null;
  allocatedCents: number;
  daysOnList: number;
};

export type WishInput = {
  title: string;
  priceCents: number;
  url: string;
  note: string;
};

export type BuyResult = {
  entryId: number;
  fromWishFundCents: number;
  fromThisMonthCents: number;
};

export type BoughtWish = {
  id: number;
  title: string;
  priceCents: number;
  image: string | null;
  boughtOn: string;
};

export type BuyInput = {
  date: string;
  envelope: Envelope | null;
  categoryId: number;
  amountCents: number;
  note: string;
};

export type PreparedImage = {
  data: string;
  width: number;
  height: number;
};

export type WishImage = {
  original: string;
  thumb: string;
  width: number;
  height: number;
  cropX: number;
  cropY: number;
  cropSize: number;
};

export type { Crop };

export type BurnInput = {
  date: string;
  envelope: Envelope | null;
  categoryId: number;
  amountCents: number;
  note: string;
};

export type BurnResult = {
  entryId: number;
  fromGeneralCents: number;
  fromWishFundCents: number;
  readyWishes: WishRef[];
  lostWishes: WishRef[];
};

export type WishShift = {
  id: number;
  title: string;
  beforeCents: number;
  afterCents: number;
};

export type RebalancePreview = {
  before: Pots;
  after: Pots;
  wishes: WishShift[];
};

export type RebalanceResult = {
  preview: RebalancePreview;
  readyWishes: WishRef[];
  lostWishes: WishRef[];
};

export const api = {
  listEntries: (month: string) => call<Entry[]>('list_entries', { month }),
  addEntry: (input: EntryInput) => call<EntryResult>('add_entry', { input }),
  updateEntry: (id: number, input: EntryInput) => call<void>('update_entry', { id, input }),
  deleteEntry: (id: number) => call<void>('delete_entry', { id }),
  monthSummary: (month: string) => call<MonthSummary>('month_summary', { month }),
  tithingSummary: () => call<TithingSummary | null>('tithing_summary'),
  streakSummary: (month: string) => call<StreakSummary>('streak_summary', { month }),
  markQuietDay: (date: string) => call<void>('mark_quiet_day', { date }),
  unmarkQuietDay: (date: string) => call<void>('unmark_quiet_day', { date }),
  getReflection: (month: string) => call<Reflection | null>('get_reflection', { month }),
  saveReflection: (month: string, text: string) => call<void>('save_reflection', { month, text }),
  exportCsv: (scope: ExportScope, month: string, path: string) =>
    call<number>('export_csv', { scope, month, path }),
  savingsSummary: () => call<Pots>('savings_summary'),
  addBurn: (input: BurnInput) => call<BurnResult>('add_burn', { input }),
  rebalancePreview: () => call<RebalancePreview>('rebalance_preview'),
  rebalance: () => call<RebalanceResult>('rebalance'),
  listWishes: () => call<Wish[]>('list_wishes'),
  addWish: (input: WishInput) => call<number>('add_wish', { input }),
  updateWish: (id: number, input: WishInput) => call<WishRef[]>('update_wish', { id, input }),
  reorderWishes: (ids: number[]) => call<WishRef[]>('reorder_wishes', { ids }),
  deleteWish: (id: number) => call<WishRef[]>('delete_wish', { id }),
  readyWishes: () => call<Wish[]>('ready_wishes'),
  listBoughtWishes: () => call<BoughtWish[]>('list_bought_wishes'),
  buyWish: (id: number, input: BuyInput) => call<BuyResult>('buy_wish', { id, input }),
  putBack: (id: number) => call<WishRef>('put_back', { id }),
  giveAway: (id: number) => call<void>('give_away', { id }),
  prepareWishImage: (bytes: number[]) => call<PreparedImage>('prepare_wish_image', { bytes }),
  prepareWishImageFile: (path: string) => call<PreparedImage>('prepare_wish_image_file', { path }),
  readClipboardImage: () => call<PreparedImage>('read_clipboard_image'),
  setWishImage: (id: number, data: string, crop: Crop) =>
    call<WishImage>('set_wish_image', { id, data, crop }),
  updateWishCrop: (id: number, crop: Crop) => call<WishImage>('update_wish_crop', { id, crop }),
  readWishImage: (id: number) => call<WishImage>('read_wish_image', { id }),
  readWishThumb: (id: number) => call<string>('read_wish_thumb', { id }),
  prepareProfileImageFile: (path: string) => call<PreparedImage>('prepare_profile_image_file', { path }),
  setProfileImage: (data: string, crop: Crop) => call<WishImage>('set_profile_image', { data, crop }),
  readProfileThumb: () => call<string>('read_profile_thumb'),
  listCategories: () => call<Category[]>('list_categories'),
  addCategory: (input: CategoryInput) => call<number>('add_category', { input }),
  updateCategory: (id: number, input: CategoryInput) => call<void>('update_category', { id, input }),
  reorderCategories: (kind: CategoryKind, ids: number[]) => call<void>('reorder_categories', { kind, ids }),
  archiveCategory: (id: number, archived: boolean) => call<void>('archive_category', { id, archived }),
  deleteCategory: (id: number) => call<void>('delete_category', { id }),
};

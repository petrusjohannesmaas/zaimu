export type Page = 'overview' | 'entries' | 'wishlist' | 'settings';

export const pages: { id: Page; name: string }[] = [
  { id: 'overview', name: 'Overview' },
  { id: 'entries', name: 'Entries' },
  { id: 'wishlist', name: 'Wishlist' },
  { id: 'settings', name: 'Settings' },
];

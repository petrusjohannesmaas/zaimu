export type Page = 'overview' | 'entries' | 'wishlist' | 'settings';

export type SettingsSection = 'appearance' | 'categories' | 'savings' | 'profile' | 'data';

export const pages: { id: Page; name: string }[] = [
  { id: 'overview', name: 'Overview' },
  { id: 'entries', name: 'Entries' },
  { id: 'wishlist', name: 'Wishlist' },
  { id: 'settings', name: 'Settings' },
];

import type { SettingsSectionId } from '$lib/components/shell';

// Home is the Overview. The sidebar shows Home, Entries, Wishlist and Savings,
// then Settings at the bottom.
export type Page = 'overview' | 'entries' | 'wishlist' | 'savings' | 'settings';

// Categories is Zaimu's own settings section, the shell's `unique` tab.
export type SettingsSection = SettingsSectionId;

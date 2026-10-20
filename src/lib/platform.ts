import { invoke } from '@tauri-apps/api/core';
import { openUrl as openUrlInBrowser } from '@tauri-apps/plugin-opener';
import { LazyStore } from '@tauri-apps/plugin-store';

// End-to-end builds keep their own settings file, so test runs never touch the
// user's settings.
const store = new LazyStore(import.meta.env.VITE_E2E ? 'settings.e2e.json' : 'settings.json', {
  autoSave: false,
});

export type SavedSettings = { theme?: unknown; accent?: unknown; lastCategoryId?: unknown };

export async function loadSettings(): Promise<SavedSettings> {
  const [theme, accent, lastCategoryId] = await Promise.all([
    store.get('theme'),
    store.get('accent'),
    store.get('lastCategoryId'),
  ]);
  return { theme, accent, lastCategoryId };
}

export async function saveSettings(values: {
  theme: string;
  accent: string;
  lastCategoryId: number | null;
}): Promise<void> {
  await store.set('theme', values.theme);
  await store.set('accent', values.accent);
  await store.set('lastCategoryId', values.lastCategoryId);
  await store.save();
}

// Calls a backend command. api.ts gives each command a typed function, so this
// file stays the only one that imports Tauri.
export async function call<T = void>(command: string, args?: Record<string, unknown>): Promise<T> {
  return invoke<T>(command, args);
}

// Opens a wish's link in the default browser.
export async function openUrl(url: string): Promise<void> {
  await openUrlInBrowser(url);
}

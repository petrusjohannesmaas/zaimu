import { invoke } from '@tauri-apps/api/core';
import { getCurrentWebview } from '@tauri-apps/api/webview';
import { open, save } from '@tauri-apps/plugin-dialog';
import { openUrl as openUrlInBrowser } from '@tauri-apps/plugin-opener';
import { LazyStore } from '@tauri-apps/plugin-store';
import type { Profile } from './profile';

// End-to-end builds keep their own settings file, so test runs never touch the
// user's settings.
const store = new LazyStore(import.meta.env.VITE_E2E ? 'settings.e2e.json' : 'settings.json', {
  autoSave: false,
});

export type SavedSettings = {
  theme?: unknown;
  accent?: unknown;
  lastCategoryId?: unknown;
  profile?: unknown;
};

export async function loadSettings(): Promise<SavedSettings> {
  const [theme, accent, lastCategoryId, profile] = await Promise.all([
    store.get('theme'),
    store.get('accent'),
    store.get('lastCategoryId'),
    store.get('profile'),
  ]);
  return { theme, accent, lastCategoryId, profile };
}

export async function saveSettings(values: {
  theme: string;
  accent: string;
  lastCategoryId: number | null;
  profile: Profile;
}): Promise<void> {
  await store.set('theme', values.theme);
  await store.set('accent', values.accent);
  await store.set('lastCategoryId', values.lastCategoryId);
  await store.set('profile', values.profile);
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

// Picks an image for a wish. An e2e build returns the path the scenario put on
// the window instead of opening the dialog.
export async function pickImageFile(): Promise<string | null> {
  if (import.meta.env.VITE_E2E && window.__zaimuImagePath) {
    const path = window.__zaimuImagePath;
    window.__zaimuImagePath = undefined;
    return path;
  }
  const selected = await open({
    multiple: false,
    directory: false,
    filters: [{ name: 'Images', extensions: ['png', 'jpg', 'jpeg', 'webp'] }],
  });
  return typeof selected === 'string' ? selected : null;
}

// Calls the handler when files are dropped on the window. Returns the function
// that stops listening.
export async function onFileDrop(handler: (paths: string[]) => void): Promise<() => void> {
  return getCurrentWebview().onDragDropEvent((event) => {
    if (event.payload.type === 'drop') handler(event.payload.paths);
  });
}

// Asks where to save a CSV file. An e2e build returns the path a scenario put
// on the window instead of opening the dialog.
export async function saveCsvFile(defaultName: string): Promise<string | null> {
  if (import.meta.env.VITE_E2E && window.__zaimuSavePath) {
    const path = window.__zaimuSavePath;
    window.__zaimuSavePath = undefined;
    return path;
  }
  const selected = await save({
    defaultPath: defaultName,
    filters: [{ name: 'CSV', extensions: ['csv'] }],
  });
  return typeof selected === 'string' ? selected : null;
}

import {
  accentCardHex,
  accentForeground,
  accentHex,
  accentTextHex,
  DEFAULT_ACCENT,
  isAccentId,
  type AccentId,
} from './accents';
import { DEFAULT_THEME, isThemePreference, resolveTheme, type ThemeId, type ThemePreference } from '../themes';
import { loadSettings, saveSettings } from './platform';
import { EMPTY_PROFILE, parseProfile, type Profile } from './profile';

let theme = $state<ThemePreference>(DEFAULT_THEME);
let accent = $state<AccentId>(DEFAULT_ACCENT);
let lastCategoryId = $state<number | null>(null);
let profile = $state<Profile>({ ...EMPTY_PROFILE });
let systemPrefersDark = $state(false);
let saveError = $state('');
let loadError = $state('');
let watched = false;

function apply() {
  const root = document.documentElement;
  const resolved = resolveTheme(theme, systemPrefersDark);
  root.dataset.theme = resolved;
  root.style.setProperty('--accent-bg', accentHex(accent));
  root.style.setProperty('--primary-foreground', accentForeground(accent));
  root.style.setProperty('--accent-card', accentCardHex(accent));
  root.style.setProperty('--accent-text', accentTextHex(accent, resolved === 'dark'));
}

// A system-theme change applies while the app is open. The listener is made
// once, on load.
function watchSystem() {
  if (watched || typeof window === 'undefined' || !window.matchMedia) return;
  watched = true;
  const media = window.matchMedia('(prefers-color-scheme: dark)');
  systemPrefersDark = media.matches;
  media.addEventListener('change', (event) => {
    systemPrefersDark = event.matches;
    if (theme === 'system') apply();
  });
}

function describe(error: unknown): string {
  if (error && typeof error === 'object' && 'message' in error) return String(error.message);
  return String(error);
}

// Saves run one after another, so two quick changes cannot interleave their
// store writes. A failure sets saveError for the page to show, and still
// rejects so a caller that waits can react. `data-settings-saving` on the root
// element is true while a save is pending, which lets an end-to-end test wait
// for the write before it restarts the app.
let saving: Promise<void> = Promise.resolve();
let pending = 0;

function markSaving() {
  document.documentElement.dataset.settingsSaving = String(pending > 0);
}

function save() {
  const values = { theme, accent, lastCategoryId, profile: { ...profile } };
  saveError = '';
  pending += 1;
  markSaving();
  saving = saving.catch(() => {});
  saving = saving
    .then(() => saveSettings(values))
    .catch((error: unknown) => {
      saveError = `Could not save your settings. ${describe(error)}`;
      throw new Error(saveError);
    })
    .finally(() => {
      pending -= 1;
      markSaving();
    });
  return saving;
}

// For callers that have no page code waiting on the result: the failure is
// already in saveError.
function saveQuietly() {
  return save().catch(() => {});
}

export const settings = {
  get theme() {
    return theme;
  },
  get resolvedTheme(): ThemeId {
    return resolveTheme(theme, systemPrefersDark);
  },
  get accent() {
    return accent;
  },
  get lastCategoryId() {
    return lastCategoryId;
  },
  get profile(): Profile {
    return profile;
  },
  get saveError() {
    return saveError;
  },
  get loadError() {
    return loadError;
  },

  // Reads the saved settings and applies them. Unknown values fall back to
  // the defaults.
  async load() {
    watchSystem();
    let saved: Awaited<ReturnType<typeof loadSettings>>;
    try {
      saved = await loadSettings();
      loadError = '';
    } catch (error) {
      saved = {};
      loadError = `Could not load your settings, so the defaults are showing. ${describe(error)}`;
    }
    theme = isThemePreference(saved.theme) ? saved.theme : DEFAULT_THEME;
    accent = isAccentId(saved.accent) ? saved.accent : DEFAULT_ACCENT;
    lastCategoryId =
      typeof saved.lastCategoryId === 'number' && Number.isInteger(saved.lastCategoryId)
        ? saved.lastCategoryId
        : null;
    profile = parseProfile(saved.profile);
    apply();
  },

  setTheme(id: ThemePreference) {
    theme = id;
    apply();
    return saveQuietly();
  },

  setAccent(id: AccentId) {
    accent = id;
    apply();
    return saveQuietly();
  },

  // Rejects when the save fails, so a form can say the category was not
  // remembered.
  setLastCategoryId(id: number) {
    lastCategoryId = id;
    return save();
  },

  setProfile(next: Profile) {
    profile = { ...next };
    return save();
  },
};

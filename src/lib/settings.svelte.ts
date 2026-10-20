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

// Saves run one after another, so two quick changes cannot interleave their
// store writes.
let saving: Promise<void> = Promise.resolve();

function save() {
  const values = { theme, accent, lastCategoryId, profile: { ...profile } };
  saving = saving.catch((error: unknown) => {
    console.error('Could not save settings', error);
  });
  saving = saving.then(() => saveSettings(values));
  return saving;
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

  // Reads the saved settings and applies them. Unknown values fall back to
  // the defaults.
  async load() {
    watchSystem();
    const saved = await loadSettings();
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
    return save();
  },

  setAccent(id: AccentId) {
    accent = id;
    apply();
    return save();
  },

  setLastCategoryId(id: number) {
    lastCategoryId = id;
    return save();
  },

  setProfile(next: Profile) {
    profile = { ...next };
    return save();
  },
};

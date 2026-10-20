import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeStore } from '../test/fake-store';

let settings: typeof import('./settings.svelte').settings;

const root = document.documentElement;
const styleVar = (name: string) => root.style.getPropertyValue(name);

beforeEach(async () => {
  vi.resetModules();
  ({ settings } = await import('./settings.svelte'));
  root.removeAttribute('data-theme');
  for (const name of ['--accent-bg', '--primary-foreground', '--accent-card', '--accent-text']) {
    root.style.removeProperty(name);
  }
});

describe('settings', () => {
  it('starts on the system theme with Blue when nothing is saved', async () => {
    fakeStore();
    await settings.load();

    expect(settings.theme).toBe('system');
    expect(settings.resolvedTheme).toBe('light');
    expect(settings.accent).toBe('blue');
    expect(root.dataset.theme).toBe('light');
    expect(styleVar('--accent-bg')).toBe('#3584e4');
  });

  it('applies the saved theme and accent', async () => {
    fakeStore({ theme: 'dark', accent: 'green' });
    await settings.load();

    expect(settings.theme).toBe('dark');
    expect(settings.accent).toBe('green');
    expect(root.dataset.theme).toBe('dark');
    expect(styleVar('--accent-bg')).toBe('#3a944a');
    expect(styleVar('--accent-card')).toMatch(/^#[0-9a-f]{6}$/);
  });

  it('falls back to system and Blue for unknown saved values', async () => {
    fakeStore({ theme: 'sepia', accent: 'mauve' });
    await settings.load();

    expect(settings.theme).toBe('system');
    expect(settings.accent).toBe('blue');
  });

  it('switches the theme immediately and saves it', async () => {
    const store = fakeStore();
    await settings.load();

    const saved = settings.setTheme('dark');
    expect(root.dataset.theme).toBe('dark');

    await saved;
    expect(store.saves.at(-1)).toEqual({
      theme: 'dark',
      accent: 'blue',
      lastCategoryId: null,
      profile: { name: '', subtitle: '', photo: false },
    });
  });

  it('switches the accent immediately and saves it', async () => {
    const store = fakeStore();
    await settings.load();

    const saved = settings.setAccent('purple');
    expect(styleVar('--accent-bg')).toBe('#9141ac');

    await saved;
    expect(store.saves.at(-1)).toEqual({
      theme: 'system',
      accent: 'purple',
      lastCategoryId: null,
      profile: { name: '', subtitle: '', photo: false },
    });
  });

  it('loads and saves the profile', async () => {
    const store = fakeStore({ profile: { name: 'Petrus', subtitle: 'Money diary', photo: true } });
    await settings.load();
    expect(settings.profile).toEqual({ name: 'Petrus', subtitle: 'Money diary', photo: true });

    await settings.setProfile({ name: 'Petrus Maas', subtitle: '', photo: false });
    expect(store.saves.at(-1)).toEqual({
      theme: 'system',
      accent: 'blue',
      lastCategoryId: null,
      profile: { name: 'Petrus Maas', subtitle: '', photo: false },
    });
  });

  it('remembers the last-used category, and drops an unknown one', async () => {
    fakeStore({ lastCategoryId: 7 });
    await settings.load();
    expect(settings.lastCategoryId).toBe(7);

    vi.resetModules();
    ({ settings } = await import('./settings.svelte'));
    fakeStore({ lastCategoryId: 'many' });
    await settings.load();
    expect(settings.lastCategoryId).toBeNull();
  });
});

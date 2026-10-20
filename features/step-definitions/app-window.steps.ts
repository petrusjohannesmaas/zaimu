import { When, Then } from '@wdio/cucumber-framework';

// `withGlobalTauri` exposes the Tauri API modules on the global object. The
// native-types declaration models core, event and log, but not the window
// module this scenario reads.
type WindowModule = {
  getCurrentWindow: () => {
    isDecorated: () => Promise<boolean>;
    innerSize: () => Promise<{ width: number; height: number }>;
  };
};

When('the app starts', async () => {
  await browser.waitUntil(async () => (await browser.getTitle()) !== '', { timeout: 20_000 });
});

Then('the main area is open with no sign-in screen', async () => {
  await $('[data-testid="app-shell"]').waitForExist({ timeout: 20_000 });
  const signIn = await browser.execute(() => {
    const text = document.body.textContent ?? '';
    return /sign in|log in|password/i.test(text) || document.querySelector('input[type="password"]') !== null;
  });
  expect(signIn).toBe(false);
});

Then('the main window is not decorated', async () => {
  const decorated = (await browser.tauri.execute(() =>
    (window.__TAURI__ as unknown as { window: WindowModule }).window.getCurrentWindow().isDecorated(),
  )) as boolean;
  expect(decorated).toBe(false);
});

Then('the window is 1366 by 768', async () => {
  const size = (await browser.tauri.execute(() =>
    (window.__TAURI__ as unknown as { window: WindowModule }).window.getCurrentWindow().innerSize(),
  )) as { width: number; height: number };
  // The compositor may round by a pixel at some scale factors.
  expect(Math.abs(size.width - 1366)).toBeLessThanOrEqual(1);
  expect(Math.abs(size.height - 768)).toBeLessThanOrEqual(1);
});

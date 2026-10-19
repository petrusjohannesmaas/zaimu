import { Given, Then, When } from '@wdio/cucumber-framework';
import { backend, openPage, settle } from './helpers';

// Empties the database and removes the saved settings, so a scenario starts
// like a first launch.
Given('no settings are saved', async () => {
  await backend('e2e_reset');
});

// Reloading the page reads the settings again, as a fresh start does, without
// the cost of relaunching the app.
Given('the app has just started', async () => {
  await browser.execute(() => {
    (window as unknown as { __zaimuOldPage?: boolean }).__zaimuOldPage = true;
    setTimeout(() => location.reload(), 0);
  });
  await browser.waitUntil(
    async () => {
      try {
        return await browser.execute(
          () =>
            !(window as unknown as { __zaimuOldPage?: boolean }).__zaimuOldPage &&
            document.querySelector('[data-testid="app-shell"]') !== null,
        );
      } catch {
        return false;
      }
    },
    { timeout: 20_000, interval: 100, timeoutMsg: 'The app did not come back after reloading' },
  );
});

When(/^I open the "([^"]+)" page$/, async (name: string) => {
  await openPage(name);
});

When('I open Settings, Appearance', async () => {
  await openPage('Settings');
  await $('nav[aria-label="Settings sections"]').$('//button[normalize-space()="Appearance"]').click();
});

Then(/^the "([^"]+)" page is open$/, async (name: string) => {
  const title = await $('[data-testid="content-panel"] h1').getText();
  expect(title.trim()).toBe(name);
});

Then(/^the "([^"]+)" icon is marked$/, async (name: string) => {
  expect(await $(`aside button[aria-label="${name}"]`).getAttribute('aria-current')).toBe('page');
});

Then('the sidebar shows the logo and "Overview, Entries, Wishlist, Settings"', async () => {
  expect(await $('aside img[alt="Zaimu"]').isExisting()).toBe(true);
  const names = await $$('aside nav button').map((button) => button.getAttribute('aria-label'));
  expect(names).toEqual(['Overview', 'Entries', 'Wishlist', 'Settings']);
});

When('I set the window to 1366 by 768', async () => {
  await browser.setWindowSize(1366, 768);
  await settle();
});

Then('every page fits without scrolling sideways', async () => {
  for (const name of ['Overview', 'Entries', 'Wishlist', 'Settings']) {
    await openPage(name);
    await settle();
    const sizes = await browser.execute(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      clientWidth: document.documentElement.clientWidth,
    }));
    if (sizes.scrollWidth > sizes.clientWidth) {
      throw new Error(`${name} scrolls sideways: ${sizes.scrollWidth} > ${sizes.clientWidth}`);
    }
  }
  await openPage('Overview');
});

Then('every control on every page shows a focus ring', async () => {
  for (const name of ['Overview', 'Entries', 'Wishlist', 'Settings']) {
    await openPage(name);
    await settle();
    const missing = await browser.execute(() => {
      const scope = document.querySelector('[data-testid="content-panel"]');
      if (!scope) throw new Error('no content panel');
      const controls = [
        ...scope.querySelectorAll<HTMLElement>('button, input, select, [tabindex]:not([tabindex="-1"])'),
      ];
      const bad: string[] = [];
      for (const control of controls) {
        if ((control as HTMLButtonElement).disabled || control.getClientRects().length === 0) continue;
        control.focus();
        const style = getComputedStyle(control);
        const outline = style.outlineStyle !== 'none' && parseFloat(style.outlineWidth) > 0;
        const shadow = style.boxShadow !== 'none';
        if (!outline && !shadow) {
          bad.push(`${control.tagName} ${control.getAttribute('aria-label') ?? control.textContent?.trim().slice(0, 40)}`);
        }
      }
      return bad;
    });
    if (missing.length > 0) throw new Error(`${name} controls without a focus ring: ${missing.join(', ')}`);
  }
  await openPage('Overview');
});

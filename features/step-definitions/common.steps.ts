import { Given, Then, When } from '@wdio/cucumber-framework';
import { backend, openPage, openSettingsSection, settle } from './helpers';

// The theme before the last "I flip the theme" step, so the next step can
// check that it changed.
let previousTheme = '';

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
  await openSettingsSection('appearance');
});

Then(/^the "([^"]+)" page is open$/, async (name: string) => {
  const title = await $('[data-testid="content-panel"] h1').getText();
  expect(title.trim()).toBe(name);
});

Then(/^the "([^"]+)" icon is marked$/, async (name: string) => {
  expect(await $(`aside button[aria-label="${name}"]`).getAttribute('aria-current')).toBe('page');
});

Then('the sidebar shows the logo and "Home, Entries, Wishlist, Savings"', async () => {
  expect(await $('aside img[alt="Zaimu"]').isExisting()).toBe(true);
  const names = await $$('aside nav button').map((button) => button.getAttribute('aria-label'));
  expect(names).toEqual(['Home', 'Entries', 'Wishlist', 'Savings']);
});

Then('the sidebar footer holds Settings, then Log out', async () => {
  const names = await $$('[data-testid="sidebar-footer"] button').map((button) => button.getAttribute('aria-label'));
  expect(names).toEqual(['Settings', 'Log out']);

  const footerIsBelow = await browser.execute(() => {
    const footer = document.querySelector('[data-testid="sidebar-footer"]');
    const pages = [...document.querySelectorAll('aside nav button')];
    if (!footer || pages.length === 0) throw new Error('The sidebar is incomplete');
    const lastPage = Math.max(...pages.map((button) => button.getBoundingClientRect().bottom));
    return footer.getBoundingClientRect().top >= lastPage;
  });
  expect(footerIsBelow).toBe(true);
});

// Tooltips are bits-ui content in a portal, so look for the label anywhere in
// the document.
When(/^I hover "([^"]+)"$/, async (testid: string) => {
  const target = $(`[data-testid="${testid}"]`);
  await target.moveTo();
  // A second small move sends the pointer event the tooltip waits for.
  await target.moveTo({ xOffset: 2, yOffset: 2 });
  // WebKitGTK's WebDriver pointer move does not reach bits-ui as a mouse
  // pointer event, so send the one the tooltip listens for.
  await browser.execute((id) => {
    const element = document.querySelector(`[data-testid="${id}"]`);
    if (!element) throw new Error(`No element called ${id}`);
    for (const type of ['pointerover', 'pointerenter', 'pointermove']) {
      element.dispatchEvent(new PointerEvent(type, { pointerType: 'mouse', bubbles: type !== 'pointerenter' }));
    }
  }, testid);
});

Then(/^a tooltip reads "([^"]+)"$/, async (label: string) => {
  await browser.waitUntil(
    () =>
      browser.execute(
        (wanted) =>
          [...document.querySelectorAll<HTMLElement>('body *')].some(
            (element) =>
              element.children.length === 0 &&
              element.textContent?.trim() === wanted &&
              element.getClientRects().length > 0,
          ),
        label,
      ),
    { timeout: 5_000, timeoutMsg: `No tooltip read "${label}"` },
  ).catch(async (error) => {
    const seen = await browser.execute(() =>
      [...document.querySelectorAll<HTMLElement>('[data-tooltip-content], [role="tooltip"], [data-state]')]
        .map((element) => `${element.tagName}[${element.getAttribute('data-state')}] ${element.textContent?.trim().slice(0, 40)}`)
        .join(' | '),
    );
    throw new Error(`${error.message}. Seen: ${seen}`);
  });
});

When(/^I click "([^"]+)"$/, async (testid: string) => {
  await $(`[data-testid="${testid}"]`).click();
});

When('I open Settings, Info', async () => {
  await openSettingsSection('info');
  await $('[data-testid="info-section"]').waitForDisplayed({ timeout: 10_000 });
});

Then(/^the Info section contains "([^"]+)" and "([^"]+)"$/, async (first: string, second: string) => {
  const text = await $('[data-testid="info-section"]').getText();
  expect(text).toContain(first);
  expect(text).toContain(second);
});

When('I flip the theme', async () => {
  previousTheme = await browser.execute(() => document.documentElement.dataset.theme ?? '');
  await $('[data-testid="theme-toggle"]').click();
  await browser.waitUntil(
    async () => (await browser.execute(() => document.documentElement.dataset.theme ?? '')) !== previousTheme,
    { timeout: 5_000, timeoutMsg: 'The theme did not change' },
  );
  await browser.waitUntil(
    async () => (await browser.execute(() => document.documentElement.dataset.settingsSaving)) !== 'true',
    { timeout: 10_000, timeoutMsg: 'The theme change was still saving' },
  );
});

Then('the app is in the other theme', async () => {
  const current = await browser.execute(() => document.documentElement.dataset.theme ?? '');
  expect(current).not.toBe(previousTheme);
  expect(['light', 'dark']).toContain(current);
  expect(await $('[data-testid="theme-toggle"]').getAttribute('aria-label')).toBe(
    current === 'dark' ? 'Switch to light theme' : 'Switch to dark theme',
  );
});

Then('the logo and icons are the same distance from the sidebar\'s left edge and the content panel', async () => {
  await settle();
  const gaps = await browser.execute(() => {
    const aside = document.querySelector('aside');
    const panel = document.querySelector('[data-testid="content-panel"]');
    if (!aside || !panel) throw new Error('The sidebar or the content panel is missing');

    const left = aside.getBoundingClientRect().left;
    // The panel curves over the sidebar, so its left edge is the sidebar's
    // visible right edge.
    const right = panel.getBoundingClientRect().left;
    const items = [
      aside.querySelector('img[alt="Zaimu"]'),
      ...aside.querySelectorAll('nav button'),
      ...aside.querySelectorAll('[data-testid="sidebar-footer"] button'),
    ];

    return items.map((item) => {
      const box = item!.getBoundingClientRect();
      return {
        name: item!.getAttribute('alt') ?? item!.getAttribute('aria-label'),
        left: box.left - left,
        right: right - box.right,
      };
    });
  });

  for (const gap of gaps) {
    if (Math.abs(gap.left - gap.right) > 1) {
      throw new Error(`${gap.name} sits ${gap.left}px from the left edge and ${gap.right}px from the content panel`);
    }
  }
});

Then('the pages are centred between the logo and the bottom icons', async () => {
  await settle();
  const gaps = await browser.execute(() => {
    const logo = document.querySelector('aside img[alt="Zaimu"]');
    const nav = document.querySelector('aside nav');
    const footer = document.querySelector('[data-testid="sidebar-footer"]');
    if (!logo || !nav || !footer) throw new Error('The sidebar is incomplete');
    const buttons = [...nav.querySelectorAll('button')];
    if (buttons.length === 0) throw new Error('The sidebar has no page buttons');

    const logoBox = logo.getBoundingClientRect();
    const footerBox = footer.getBoundingClientRect();
    const first = buttons[0].getBoundingClientRect();
    const last = buttons[buttons.length - 1].getBoundingClientRect();
    return { above: first.top - logoBox.bottom, below: footerBox.top - last.bottom };
  });

  if (Math.abs(gaps.above - gaps.below) > 1) {
    throw new Error(`The pages sit ${gaps.above}px below the logo and ${gaps.below}px above the bottom icons`);
  }
});

When(/^I set the window to (\d+) by (\d+)$/, async (width: string, height: string) => {
  await browser.setWindowSize(Number(width), Number(height));
  await settle();
});

Then('every page fits without scrolling sideways', async () => {
  for (const name of ['Home', 'Entries', 'Wishlist', 'Savings', 'Settings']) {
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
  await openPage('Home');
});

Then('every control on every page shows a focus ring', async () => {
  for (const name of ['Home', 'Entries', 'Wishlist', 'Savings', 'Settings']) {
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
  await openPage('Home');
});

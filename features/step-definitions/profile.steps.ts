import { When, Then } from '@wdio/cucumber-framework';
import { join } from 'node:path';
import { openPage, setField, settle } from './helpers';

const FIXTURE = join(process.cwd(), 'features/fixtures/wish-photo.png');

When('I open Settings, Profile', async () => {
  await openPage('Settings');
  await $('nav[aria-label="Settings sections"]').$('//button[normalize-space()="Profile"]').click();
  await $('[data-testid="profile-settings"]').waitForDisplayed({ timeout: 10_000 });
});

When('I follow "Add your name"', async () => {
  await $('[data-testid="profile-add-name"]').click();
  await browser.waitUntil(
    async () => (await $('[data-testid="content-panel"] h1').getText()).trim() === 'Settings',
    { timeout: 5_000, timeoutMsg: 'Settings did not open' },
  );
  await $('[data-testid="profile-settings"]').waitForDisplayed({ timeout: 10_000 });
});

Then('the Profile settings are open', async () => {
  expect(await $('[data-testid="profile-settings"]').isDisplayed()).toBe(true);
  expect(
    await $('nav[aria-label="Settings sections"]').$('//button[normalize-space()="Profile"]').getAttribute('aria-current'),
  ).toBe('page');
});

When(/^I set the profile name to "([^"]+)"$/, async (name: string) => {
  await setField('profile-settings', 'profile-name', name);
});

When(/^I set the profile subtitle to "([^"]+)"$/, async (subtitle: string) => {
  await setField('profile-settings', 'profile-subtitle', subtitle);
});

When('I choose the test image for the profile', async () => {
  await browser.execute((path) => {
    window.__zaimuImagePath = path;
  }, FIXTURE);
  await $('[data-testid="profile-choose-photo"]').click();
  await $('[data-testid="image-cropper"]').waitForDisplayed({ timeout: 15_000 });
  await settle();
});

When('I save the profile', async () => {
  await $('[data-testid="profile-save"]').click();
  await $('[data-testid="profile-saved"]').waitForDisplayed({ timeout: 15_000 });
  await settle();
});

Then(/^the header shows the initials "([^"]+)"$/, async (wanted: string) => {
  await browser.waitUntil(
    async () => (await (await $('[data-testid="profile-initials"]')).getText()).trim() === wanted,
    { timeout: 10_000, timeoutMsg: `The header initials did not become ${wanted}` },
  );
});

Then('the header shows "?"', async () => {
  await browser.waitUntil(
    async () => (await (await $('[data-testid="profile-initials"]')).getText()).trim() === '?',
    { timeout: 10_000, timeoutMsg: 'The header did not show ?' },
  );
});

Then(/^the header offers "([^"]+)"$/, async (text: string) => {
  const control = await $('[data-testid="profile-add-name"]');
  expect(await control.isDisplayed()).toBe(true);
  expect((await control.getText()).trim()).toBe(text);
});

Then(/^the header shows the name "([^"]+)"$/, async (name: string) => {
  await browser.waitUntil(
    async () => (await (await $('[data-testid="profile-name"]')).getText()).trim() === name,
    { timeout: 10_000, timeoutMsg: `The header name did not become ${name}` },
  );
});

Then(/^the header shows the subtitle "([^"]+)"$/, async (subtitle: string) => {
  await browser.waitUntil(
    async () => (await (await $('[data-testid="profile-subtitle"]')).getText()).trim() === subtitle,
    { timeout: 10_000, timeoutMsg: `The header subtitle did not become ${subtitle}` },
  );
});

Then('the header shows the profile photo', async () => {
  await browser.waitUntil(
    () =>
      browser.execute(() => {
        const photo = document.querySelector<HTMLImageElement>('[data-testid="profile-photo"]');
        return Boolean(photo && photo.naturalWidth > 0);
      }),
    { timeout: 15_000, timeoutMsg: 'The header did not show the profile photo' },
  );
});

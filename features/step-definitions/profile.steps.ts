import { Given, When, Then } from '@wdio/cucumber-framework';
import { join } from 'node:path';
import { backend, openPage, openSettingsSection, setField, settle } from './helpers';

const FIXTURE = join(process.cwd(), 'features/fixtures/wish-photo.png');

When('I open Settings, Profile', async () => {
  await openSettingsSection('profile');
  await $('[data-testid="profile-settings"]').waitForDisplayed({ timeout: 10_000 });
});

// The profile menu's card renders in a portal, so look it up from the
// document, not from the header.
async function openProfileMenu() {
  await $('[data-testid="profile-menu"]').click();
  await $('[data-testid="profile-card"]').waitForDisplayed({ timeout: 5_000 });
}

When('I open the profile menu', async () => {
  await openProfileMenu();
});

When('I follow "Add your name"', async () => {
  await $('[data-testid="profile-edit"]').click();
  await browser.waitUntil(
    async () => (await $('[data-testid="content-panel"] h1').getText()).trim() === 'Settings',
    { timeout: 5_000, timeoutMsg: 'Settings did not open' },
  );
  await $('[data-testid="profile-settings"]').waitForDisplayed({ timeout: 10_000 });
});

Then('the Profile settings are open', async () => {
  expect(await $('[data-testid="profile-settings"]').isDisplayed()).toBe(true);
  expect(await $('[data-testid="settings-tab-profile"]').getAttribute('aria-current')).toBe('page');
});

When(/^I set the profile name to "([^"]+)"$/, async (name: string) => {
  await setField('profile-settings', 'profile-name', name);
});

When(/^I set the profile subtitle to "([^"]+)"$/, async (subtitle: string) => {
  await setField('profile-settings', 'profile-subtitle', subtitle);
});

async function chooseImage(path: string) {
  await browser.execute((wanted) => {
    window.__zaimuImagePath = wanted;
  }, path);
  await $('[data-testid="profile-choose-photo"]').click();
  await $('[data-testid="image-cropper"]').waitForDisplayed({ timeout: 15_000 });
  await settle();
}

When('I choose the test image for the profile', async () => {
  await chooseImage(FIXTURE);
});

Given(/^I saved "([^"]+)" as the profile photo$/, async (file: string) => {
  await openSettingsSection('profile');
  await $('[data-testid="profile-settings"]').waitForDisplayed({ timeout: 10_000 });
  await chooseImage(join(process.cwd(), 'features/fixtures', file));
  await saveProfile();
});

When(/^I save "([^"]+)" as the profile photo instead$/, async (file: string) => {
  await chooseImage(join(process.cwd(), 'features/fixtures', file));
  await saveProfile();
});

async function saveProfile() {
  await $('[data-testid="profile-save"]').click();
  await $('[data-testid="profile-saved"]').waitForDisplayed({ timeout: 15_000 });
  await settle();
}

When('I save the profile', async () => {
  await saveProfile();
});

Then(/^the header shows the initials "([^"]+)"$/, async (wanted: string) => {
  await browser.waitUntil(
    async () => (await (await $('[data-testid="profile-initials"]')).getText()).trim() === wanted,
    { timeout: 10_000, timeoutMsg: `The header initials did not become ${wanted}` },
  );
});

Then('the header shows no initials', async () => {
  await browser.waitUntil(
    async () => (await (await $('[data-testid="profile-initials"]')).getText()).trim() === '',
    { timeout: 10_000, timeoutMsg: 'The header showed initials' },
  );
});

Then(/^the profile menu offers "([^"]+)"$/, async (text: string) => {
  const control = await $('[data-testid="profile-edit"]');
  expect(await control.isDisplayed()).toBe(true);
  expect((await control.getText()).trim()).toBe(text);
});

Then(/^the profile card shows the name "([^"]+)"$/, async (name: string) => {
  await browser.waitUntil(
    async () => (await (await $('[data-testid="profile-card"] [data-testid="profile-name"]')).getText()).trim() === name,
    { timeout: 10_000, timeoutMsg: `The card name did not become ${name}` },
  );
});

Then(/^the profile card shows the subtitle "([^"]+)"$/, async (subtitle: string) => {
  await browser.waitUntil(
    async () =>
      (await (await $('[data-testid="profile-card"] [data-testid="profile-subtitle"]')).getText()).trim() === subtitle,
    { timeout: 10_000, timeoutMsg: `The card subtitle did not become ${subtitle}` },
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

Then("the profile card's photo is the current profile thumbnail", async () => {
  const thumb = await backend<string>('read_profile_thumb');
  const expected = `data:image/jpeg;base64,${thumb}`;
  await browser.waitUntil(
    async () => (await $('[data-testid="profile-card"] [data-testid="profile-photo"]').getAttribute('src')) === expected,
    { timeout: 10_000, timeoutMsg: "The card's photo is not the current thumbnail" },
  );
});

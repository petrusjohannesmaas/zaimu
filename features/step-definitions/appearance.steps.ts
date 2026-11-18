import { Then, When } from '@wdio/cucumber-framework';
import { restartApp } from './app';
import { toHex } from './helpers';

Then('the app follows the system theme', async () => {
  const expected = await browser.execute(() =>
    window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light',
  );
  const actual = await browser.execute(() => document.documentElement.dataset.theme);
  expect(actual).toBe(expected);
});

Then(/^the app uses the "([^"]+)" theme$/, async (name: string) => {
  const actual = await browser.execute(() => document.documentElement.dataset.theme);
  expect(actual).toBe(name.toLowerCase());
});

Then(/^the window background is "([^"]+)"$/, async (colour: string) => {
  const actual = await browser.execute(() => getComputedStyle(document.body).backgroundColor);
  expect(toHex(actual)).toBe(colour.toLowerCase());
});

Then(/^the accent colour is "([^"]+)"$/, async (colour: string) => {
  const actual = await browser.execute(() =>
    getComputedStyle(document.documentElement).getPropertyValue('--accent-bg').trim(),
  );
  expect(actual.toLowerCase()).toBe(colour.toLowerCase());
});

Then("the sidebar stays grey and the open page's icon is in the accent colour", async () => {
  // A string script keeps the bundler from adding helpers the page lacks.
  const read = () =>
    browser.execute(`
    var probe = function (property, value) {
      var el = document.createElement('div');
      el.style.setProperty(property, value);
      document.body.appendChild(el);
      var read = getComputedStyle(el).getPropertyValue(property);
      el.remove();
      return read;
    };
    var aside = document.querySelector('aside');
    var button = document.querySelector('aside [aria-current="page"]');
    return {
      sidebar: getComputedStyle(aside).backgroundColor,
      secondary: probe('background-color', 'var(--secondary)'),
      icon: getComputedStyle(button).color,
      accentText: probe('color', 'var(--accent-text)'),
      buttonBackground: getComputedStyle(button).backgroundColor,
    };
  `) as Promise<Record<string, string>>;
  let result = await read();
  expect(result.sidebar).toBe(result.secondary);
  // The icon fades to the accent with transition-colors, so wait for it to arrive.
  await browser.waitUntil(
    async () => {
      result = await read();
      return result.icon === result.accentText;
    },
    {
      timeout: 5000,
      timeoutMsg: 'the open page icon never reached --accent-text',
    },
  ).catch((error: Error) => {
    throw new Error(`${error.message}. Last colour seen ${result.icon}, expected ${result.accentText}`);
  });
  expect(result.buttonBackground).not.toBe('rgba(0, 0, 0, 0)');
  expect(result.buttonBackground).not.toBe('transparent');
});

Then(/^the theme selector offers "([^"]+)" with "([^"]+)" chosen$/, async (names: string, chosen: string) => {
  const offered = await $$('[role="group"][aria-label="Theme"] button');
  const labels: string[] = [];
  for (const button of offered) labels.push((await button.getText()).trim());
  expect(labels).toEqual(names.split(', '));
  const pressed = await $$('[role="group"][aria-label="Theme"] button[aria-pressed="true"]');
  const chosenLabels: string[] = [];
  for (const button of pressed) chosenLabels.push((await button.getText()).trim());
  expect(chosenLabels).toEqual([chosen]);
});

Then(
  /^the accent swatches are "([^"]+)" with "([^"]+)" chosen$/,
  async (names: string, chosen: string) => {
    const offered = await $$('[role="group"][aria-label="Accent colour"] button');
    const labels: string[] = [];
    for (const button of offered) labels.push((await button.getAttribute('aria-label')) ?? '');
    expect(labels).toEqual(names.split(', '));
    const pressed = await $$('[role="group"][aria-label="Accent colour"] button[aria-pressed="true"]');
    const chosenLabels: string[] = [];
    for (const button of pressed) chosenLabels.push((await button.getAttribute('aria-label')) ?? '');
    expect(chosenLabels).toEqual([chosen]);
  },
);

When(/^I choose the "([^"]+)" theme$/, async (name: string) => {
  await $('[role="group"][aria-label="Theme"]').$(`//button[normalize-space()="${name}"]`).click();
});

When(/^I choose the "([^"]+)" accent$/, async (name: string) => {
  await $('[role="group"][aria-label="Accent colour"]').$(`//button[@aria-label="${name}"]`).click();
});

// The settings write is asynchronous, so the app must finish it before it
// exits. The page marks the root element while a save is pending.
When('the app restarts', { timeout: 120_000 }, async () => {
  await browser.waitUntil(
    async () =>
      (await browser.execute(() => document.documentElement.dataset.settingsSaving)) !== 'true',
    { timeout: 10_000, timeoutMsg: 'The settings were still saving' },
  );
  await restartApp();
});

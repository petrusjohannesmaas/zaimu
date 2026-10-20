import { Then, When } from '@wdio/cucumber-framework';
import { chooseOption, openPage, settle } from './helpers';

async function fill(testid: string, value: string) {
  const input = await $(`[data-testid="${testid}"]`);
  await input.waitForDisplayed({ timeout: 10_000 });
  await input.setValue(value);
  // Send the events a typed keystroke sends, in case WebKitGTK set the value
  // without them.
  await browser.execute(
    (id, wanted) => {
      const element = document.querySelector<HTMLInputElement>(`[data-testid="${id}"]`);
      if (!element) return;
      if (element.value !== wanted) element.value = wanted;
      element.dispatchEvent(new Event('input', { bubbles: true }));
      element.dispatchEvent(new Event('change', { bubbles: true }));
    },
    testid,
    value,
  );
  await browser.waitUntil(async () => (await input.getValue()) === value, {
    timeout: 5_000,
    timeoutMsg: `The ${testid} field did not take ${value}`,
  });
}

async function categoryRow(name: string) {
  const rows = await $$('[data-category-id]');
  for (const row of rows) {
    const edit = await row.$('[data-testid="category-edit"]');
    if ((await edit.getAttribute('aria-label')) === `Edit ${name}`) return row;
  }
  throw new Error(`No category row called ${name}`);
}

async function categoryGone(name: string) {
  await browser.waitUntil(
    async () => {
      try {
        await categoryRow(name);
        return false;
      } catch {
        return true;
      }
    },
    { timeout: 5_000, timeoutMsg: `The category ${name} is still listed` },
  );
}

async function formClosed(testid: string) {
  await browser.waitUntil(
    async () => {
      const form = await $(`[data-testid="${testid}"]`);
      return !(await form.isExisting()) || !(await form.isDisplayed());
    },
    { timeout: 10_000, timeoutMsg: `The ${testid} did not close` },
  );
}

async function entryCategoryOptions(): Promise<string[]> {
  const select = await $('[data-testid="entry-category"]');
  await select.waitForDisplayed({ timeout: 10_000 });
  const options = await select.$$('option');
  const labels: string[] = [];
  for (const option of options) labels.push((await option.getText()).trim());
  return labels;
}

When('I open Settings, Categories', async () => {
  await openPage('Settings');
  await $('nav[aria-label="Settings sections"]').$('//button[normalize-space()="Categories"]').click();
  await $('[data-testid="categories-page"]').waitForDisplayed({ timeout: 10_000 });
});

Then(/^the category list has (\d+) spending and (\d+) income categories$/, async (spending: string, income: string) => {
  expect(await $$('[data-category-kind="spending"]')).toHaveLength(Number(spending));
  expect(await $$('[data-category-kind="income"]')).toHaveLength(Number(income));
});

Then(
  /^"([^"]+)" is a spending category with the "([^"]+)" envelope and the "([^"]+)" icon$/,
  async (name: string, envelope: string, icon: string) => {
    const row = await categoryRow(name);
    expect(await row.getAttribute('data-category-kind')).toBe('spending');
    expect(await row.getAttribute('data-icon')).toBe(icon);
    expect(await row.getText()).toContain(envelope);
  },
);

Then(/^"([^"]+)" is an income category$/, async (name: string) => {
  const row = await categoryRow(name);
  expect(await row.getAttribute('data-category-kind')).toBe('income');
});

When(
  /^I add a spending category called "([^"]+)" with the envelope "([^"]+)"$/,
  async (name: string, envelope: string) => {
    await $('[data-testid="add-category"]').click();
    const form = await $('[data-testid="category-form"]');
    await form.waitForDisplayed({ timeout: 10_000 });
    await fill('category-name', name);
    await chooseOption('category-envelope', envelope.toLowerCase());
  },
);

When(/^I give it the icon "([^"]+)"$/, async (icon: string) => {
  await $('[data-testid="category-icon"]').click();
  const picker = await $('[data-testid="icon-picker"]');
  await picker.waitForDisplayed({ timeout: 10_000 });
  await fill('icon-search', icon);
  await browser.waitUntil(async () => $('[data-testid="icon-preview"]').isExisting(), {
    timeout: 5_000,
    timeoutMsg: `The icon ${icon} was not previewed`,
  });
  await $('[data-testid="icon-save"]').click();
  await formClosed('icon-picker');
});

When('I save the category', async () => {
  await $('[data-testid="category-save"]').click();
  await formClosed('category-form');
});

Then(/^the category "([^"]+)" shows with the icon "([^"]+)"$/, async (name: string, icon: string) => {
  await settle();
  const row = await categoryRow(name);
  expect(await row.getAttribute('data-icon')).toBe(icon);
});

Then(/^the category list offers "([^"]+)" among the spending categories$/, async (name: string) => {
  const options = await entryCategoryOptions();
  expect(options).toContain(name);
});

Then(/^the category list does not offer "([^"]+)"$/, async (name: string) => {
  const options = await entryCategoryOptions();
  expect(options).not.toContain(name);
});

When(/^I rename "([^"]+)" to "([^"]+)"$/, async (from: string, to: string) => {
  const row = await categoryRow(from);
  await (await row.$('[data-testid="category-edit"]')).click();
  const form = await $('[data-testid="category-form"]');
  await form.waitForDisplayed({ timeout: 10_000 });
  await fill('category-name', to);
  await $('[data-testid="category-save"]').click();
  await formClosed('category-form');
  await categoryRow(to);
});

Then(/^the entry for "([^"]+)" names the category "([^"]+)"$/, async (note: string, category: string) => {
  const rows = await $$('[data-testid="entry-row"]');
  for (const row of rows) {
    const text = await row.getText();
    if (text.includes(note)) {
      expect(text).toContain(category);
      return;
    }
  }
  throw new Error(`No entry row holds ${note}`);
});

When(/^I archive "([^"]+)"$/, async (name: string) => {
  const row = await categoryRow(name);
  await (await row.$('[data-testid="category-archive"]')).click();
  await browser.waitUntil(
    async () => {
      const fresh = await categoryRow(name);
      return (await fresh.getText()).includes('Archived');
    },
    { timeout: 5_000, timeoutMsg: `${name} did not show as archived` },
  );
});

Then(/^"([^"]+)" has no delete button$/, async (name: string) => {
  const row = await categoryRow(name);
  expect(await row.$('[data-testid="category-delete"]').isExisting()).toBe(false);
});

Then(/^"([^"]+)" has a delete button$/, async (name: string) => {
  const row = await categoryRow(name);
  expect(await row.$('[data-testid="category-delete"]').isExisting()).toBe(true);
});

When(/^I delete "([^"]+)"$/, async (name: string) => {
  const row = await categoryRow(name);
  await (await row.$('[data-testid="category-delete"]')).click();
  await $('[data-testid="confirm-dialog"]').waitForDisplayed({ timeout: 5_000 });
});

Then(/^the category "([^"]+)" is gone$/, async (name: string) => {
  await categoryGone(name);
});

When('I start adding a category', async () => {
  await $('[data-testid="add-category"]').click();
  await $('[data-testid="category-form"]').waitForDisplayed({ timeout: 10_000 });
});

When(/^I type the icon name "([^"]+)"$/, async (icon: string) => {
  await $('[data-testid="category-icon"]').click();
  await $('[data-testid="icon-picker"]').waitForDisplayed({ timeout: 10_000 });
  await fill('icon-search', icon);
  await browser.waitUntil(
    async () =>
      (await $('[data-testid="icon-unknown"]').isExisting()) || (await $('[data-testid="icon-preview"]').isExisting()),
    { timeout: 5_000, timeoutMsg: `The icon picker did not respond to ${icon}` },
  );
});

Then(/^the icon picker says "([^"]+)"$/, async (message: string) => {
  expect((await $('[data-testid="icon-unknown"]').getText()).trim()).toBe(message);
});

Then('the icon save button is disabled', async () => {
  expect(await $('[data-testid="icon-save"]').isEnabled()).toBe(false);
});

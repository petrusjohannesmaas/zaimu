import { Given, Then, When } from '@wdio/cucumber-framework';
import { backend, chooseOption, openPage, settle } from './helpers';

function pad(value: number): string {
  return String(value).padStart(2, '0');
}

function localToday(): string {
  const now = new Date();
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

function cents(amount: string): number {
  return Math.round(Number(amount.replace(/,/g, '')) * 100);
}

async function categories(): Promise<{ id: number; name: string; defaultEnvelope: string | null }[]> {
  return backend('list_categories');
}

async function categoryId(name: string): Promise<number> {
  const wanted = (await categories()).find((category) => category.name === name);
  if (!wanted) throw new Error(`No category called ${name}`);
  return wanted.id;
}

async function setField(testid: string, value: string) {
  const element = await $(`[data-testid="${testid}"]`);
  await element.waitForDisplayed({ timeout: 10_000 });
  // WebDriver's setValue updates the DOM without an input event in WebKitGTK.
  await browser.execute(
    (id, wanted) => {
      const input = document.querySelector<HTMLInputElement>(`[data-testid="${id}"]`);
      if (!input) throw new Error(`No field called ${id}`);
      input.value = wanted;
      input.dispatchEvent(new Event('input', { bubbles: true }));
      input.dispatchEvent(new Event('change', { bubbles: true }));
    },
    testid,
    value,
  );
  await browser.waitUntil(async () => (await element.getValue()) === value, {
    timeout: 5_000,
    timeoutMsg: `The ${testid} field did not take ${value}`,
  });
}

async function openSavings() {
  await openPage('Settings');
  await $('nav[aria-label="Settings sections"]').$('//button[normalize-space()="Savings"]').click();
  await $('[data-testid="savings-general"]').waitForDisplayed({ timeout: 10_000 });
  await settle();
}

async function addSaving(amount: string) {
  const saving = (await categories()).find((category) => category.name === 'Savings');
  if (!saving) throw new Error('No Savings category');
  await backend('add_entry', {
    input: {
      date: localToday(),
      kind: 'spent',
      envelope: 'saving',
      categoryId: saving.id,
      amountCents: cents(amount),
      note: 'Monthly saving',
    },
  });
}

async function addBurn(amount: string, category: string, note: string) {
  const id = await categoryId(category);
  const wanted = (await categories()).find((item) => item.id === id);
  await backend('add_burn', {
    input: {
      date: localToday(),
      envelope: wanted?.defaultEnvelope ?? 'surprise',
      categoryId: id,
      amountCents: cents(amount),
      note,
    },
  });
}

Given(/^a saving of "([^"]+)"$/, async (amount: string) => {
  await addSaving(amount);
});

Given(/^a burn of "([^"]+)" for "([^"]+)" with the note "([^"]+)"$/, async (amount: string, category: string, note: string) => {
  await addBurn(amount, category, note);
});

When('I open Settings, Savings', async () => {
  await openSavings();
});

When(/^I show the "([^"]+)" carousel slide$/, async (name: string) => {
  await $(`[aria-label="Show ${name}"]`).click();
  await browser.waitUntil(
    async () => (await (await $('[data-testid="carousel"]')).getAttribute('data-slide')) === name.toLowerCase().replaceAll(' ', '-'),
    { timeout: 5_000, timeoutMsg: `The carousel did not show ${name}` },
  );
});

Then(/^the carousel shows "([^"]+)"$/, async (text: string) => {
  await browser.waitUntil(async () => (await (await $('[data-testid="carousel-body"]')).getText()).includes(text), {
    timeout: 10_000,
    timeoutMsg: `The carousel did not show ${text}`,
  });
});

When('I ask to burn savings', async () => {
  await $('[data-testid="burn-savings-button"]').click();
  await $('[data-testid="burn-start"]').waitForDisplayed({ timeout: 10_000 });
});

When('I log what the burn paid for', async () => {
  await $('[data-testid="burn-start"]').click();
  await $('[data-testid="burn-amount"]').waitForDisplayed({ timeout: 10_000 });
});

When(
  /^I enter a burn of "([^"]+)" for "([^"]+)" with the note "([^"]+)"$/,
  async (amount: string, category: string, note: string) => {
    await setField('burn-amount', amount);
    await chooseOption('burn-category', String(await categoryId(category)));
    await setField('burn-note', note);
    await settle();
  },
);

When('I save the burn', async () => {
  await $('[data-testid="burn-save"]').click();
  // A good save closes the form; a refused one leaves the form and its reason.
  await browser.waitUntil(
    async () =>
      !(await $('[data-testid="burn-form"]').isExisting()) || (await $('[data-testid="burn-error"]').isExisting()),
    { timeout: 10_000, timeoutMsg: 'The burn form neither closed nor showed a reason' },
  );
});

When('I close the burn overlay', async () => {
  await $('[data-testid="burn-close"]').click();
  await browser.waitUntil(async () => !(await $('[data-testid="overlay"]').isExisting()), {
    timeout: 5_000,
    timeoutMsg: 'The burn overlay stayed open',
  });
});

When('I cancel the burn', async () => {
  await $('[data-testid="burn-cancel"]').click();
  await browser.waitUntil(async () => !(await $('[data-testid="burn-form"]').isExisting()), {
    timeout: 5_000,
    timeoutMsg: 'The burn form stayed open',
  });
});

Then(/^the burn form says "([^"]+)"$/, async (message: string) => {
  const error = await $('[data-testid="burn-error"]');
  await error.waitForDisplayed({ timeout: 5_000 });
  expect(await error.getText()).toContain(message);
});

Then(/^the burn form does not offer the "([^"]+)" envelope$/, async (envelope: string) => {
  const values = await browser.execute(() =>
    [...(document.querySelector('[data-testid="burn-envelope"]') as HTMLSelectElement).options].map((option) => option.value),
  );
  expect(values).not.toContain(envelope);
  expect(values.length).toBeGreaterThan(0);
});

Then(/^the burn overlay names "([^"]+)"$/, async (title: string) => {
  await browser.waitUntil(async () => (await (await $('[data-testid="burn-lost-wishes"]')).getText()).includes(title), {
    timeout: 10_000,
    timeoutMsg: `The burn overlay did not name ${title}`,
  });
});

Then(/^the savings pots show "([^"]+)" and "([^"]+)"$/, async (general: string, wishFund: string) => {
  await browser.waitUntil(
    async () =>
      (await (await $('[data-testid="savings-general"]')).getText()).trim() === general &&
      (await (await $('[data-testid="savings-wish-fund"]')).getText()).trim() === wishFund,
    { timeout: 10_000, timeoutMsg: `The pots did not become ${general} and ${wishFund}` },
  );
});

Then('the burn and rebalance buttons are disabled', async () => {
  expect(await $('[data-testid="burn-savings-button"]').isEnabled()).toBe(false);
  expect(await $('[data-testid="rebalance-button"]').isEnabled()).toBe(false);
});

Then('the zero savings message shows', async () => {
  expect(await (await $('[data-testid="zero-savings-message"]')).getText()).toContain(
    'No savings to draw on right now',
  );
});

When('I open the rebalance preview', async () => {
  await $('[data-testid="rebalance-button"]').click();
  await $('[data-testid="rebalance-after"]').waitForDisplayed({ timeout: 10_000 });
});

Then(/^the rebalance shows "([^"]+)" and "([^"]+)"$/, async (general: string, wishFund: string) => {
  const after = await (await $('[data-testid="rebalance-after"]')).getText();
  expect(after).toContain(general);
  expect(after).toContain(wishFund);
});

When('I confirm the rebalance', async () => {
  await $('[data-testid="rebalance-confirm"]').click();
  await browser.waitUntil(async () => !(await $('[data-testid="rebalance-dialog"]').isExisting()), {
    timeout: 5_000,
    timeoutMsg: 'The rebalance dialog stayed open',
  });
  await settle();
});

Then('no burn was saved', async () => {
  const entries = await backend<{ fromSavings: boolean }[]>('list_entries', { month: localToday().slice(0, 7) });
  expect(entries.some((entry) => entry.fromSavings)).toBe(false);
});

When('I try to delete the entry', async () => {
  await $('[data-testid="entry-delete"]').click();
  await $('[data-testid="confirm-dialog"]').waitForDisplayed({ timeout: 5_000 });
  await $('[data-testid="confirm-accept"]').click();
  await $('[data-testid="entry-error"]').waitForDisplayed({ timeout: 10_000 });
});

Then(/^the "([^"]+)" entry shows a flame$/, async (note: string) => {
  await browser.waitUntil(
    () =>
      browser.execute((wanted) => {
        const rows = [...document.querySelectorAll<HTMLElement>('[data-testid="entry-row"]')];
        return rows.some(
          (row) =>
            row.textContent?.includes(wanted) && row.querySelector('[data-testid="entry-flame"]') !== null,
        );
      }, note),
    { timeout: 10_000, timeoutMsg: `The ${note} entry did not show a flame` },
  );
});

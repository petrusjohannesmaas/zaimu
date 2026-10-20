import { Given, Then, When } from '@wdio/cucumber-framework';
import { backend } from './helpers';

type Category = { id: number; name: string; defaultEnvelope: string | null; isTithing: boolean };

async function categories(): Promise<Category[]> {
  return backend<Category[]>('list_categories');
}

function cents(amount: string): number {
  return Math.round(Number(amount.replace(/,/g, '')) * 100);
}

function localToday(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

Given(
  /^an income of "([^"]+)" for "([^"]+)" with the note "([^"]+)"$/,
  async (amount: string, name: string, note: string) => {
    const wanted = (await categories()).find((category) => category.name === name);
    if (!wanted) throw new Error(`No category called ${name}`);
    await backend('add_entry', {
      input: {
        date: localToday(),
        kind: 'received',
        envelope: null,
        categoryId: wanted.id,
        amountCents: cents(amount),
        note,
      },
    });
  },
);

Given(/^tithing of "([^"]+)" with the note "([^"]+)"$/, async (amount: string, note: string) => {
  const wanted = (await categories()).find((category) => category.isTithing);
  if (!wanted) throw new Error('No category is flagged for tithing');
  await backend('add_entry', {
    input: {
      date: localToday(),
      kind: 'spent',
      envelope: wanted.defaultEnvelope,
      categoryId: wanted.id,
      amountCents: cents(amount),
      note,
    },
  });
});

When(/^I archive the "([^"]+)" category$/, async (name: string) => {
  const wanted = (await categories()).find((category) => category.name === name);
  if (!wanted) throw new Error(`No category called ${name}`);
  await backend('archive_category', { id: wanted.id, archived: true });
});

Then(/^the tithing block says "([^"]+)"$/, async (text: string) => {
  await browser.waitUntil(
    async () => {
      const block = await $('[data-testid="tithing-block"]');
      return (await block.isExisting()) && (await block.getText()).includes(text);
    },
    { timeout: 10_000, timeoutMsg: `The tithing block did not say ${text}` },
  );
});

Then(/^the tithing block shows "([^"]+)"$/, async (text: string) => {
  await browser.waitUntil(
    async () => {
      const block = await $('[data-testid="tithing-block"]');
      return (await block.isExisting()) && (await block.getText()).includes(text);
    },
    { timeout: 10_000, timeoutMsg: `The tithing block did not show ${text}` },
  );
});

Then(/^the tithing block shows an income of "([^"]+)"$/, async (amount: string) => {
  await browser.waitUntil(async () => (await (await $('[data-testid="tithing-income"]')).getText()).trim() === amount, {
    timeout: 10_000,
    timeoutMsg: `The tithing income did not become ${amount}`,
  });
});

Then('the tithing block is hidden', async () => {
  expect(await $('[data-testid="tithing-block"]').isExisting()).toBe(false);
});

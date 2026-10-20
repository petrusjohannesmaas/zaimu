import { Given, Then, When } from '@wdio/cucumber-framework';
import { backend, chooseOption, openPage, selectValue, settle } from './helpers';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const FULL_MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

function pad(value: number): string {
  return String(value).padStart(2, '0');
}

function localToday(): string {
  const now = new Date();
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

function shortLabel(day: string): string {
  const [year, month, date] = day.split('-').map(Number);
  return `${date} ${MONTHS[month - 1]} ${year}`;
}

async function setAmount(value: string) {
  await setField('entry-amount', value);
}

async function currentForm() {
  const forms = await $$('[data-testid="entry-form"]');
  for (let index = forms.length - 1; index >= 0; index -= 1) {
    if (await forms[index].isDisplayed()) return forms[index];
  }
  throw new Error('No entry form is open');
}

async function formField(testid: string) {
  const form = await currentForm();
  const element = await form.$(`[data-testid="${testid}"]`);
  await element.waitForDisplayed({ timeout: 10_000 });
  return element;
}

async function field(testid: string) {
  const element = await $(`[data-testid="${testid}"]`);
  await element.waitForDisplayed({ timeout: 10_000 });
  return element;
}

async function setField(testid: string, value: string) {
  const element = testid.startsWith('entry-') ? await formField(testid) : await field(testid);
  // WebDriver's setValue updates the DOM without an input event in WebKitGTK,
  // so send the value and the events a real keystroke sends.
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

async function formOpen(): Promise<boolean> {
  const form = await $('[data-testid="entry-form"]');
  return (await form.isExisting()) && (await form.isDisplayed());
}

async function waitForForm(open: boolean) {
  await browser.waitUntil(async () => (await formOpen()) === open, {
    timeout: 10_000,
    timeoutMsg: `The entry form did not ${open ? 'open' : 'close'}`,
  });
}

async function rowWith(text: string) {
  const rows = await $$('[data-testid="entry-row"]');
  for (const row of rows) {
    if ((await row.getText()).includes(text)) return row;
  }
  throw new Error(`No entry row holds ${text}`);
}

When('I press Ctrl+N', async () => {
  await browser.keys(['Control', 'n']);
  await waitForForm(true);
});

Then("the entry form is open with today's date", async () => {
  await waitForForm(true);
  const value = await (await formField('entry-date')).getValue();
  expect(value).toBe(localToday());
  await browser.waitUntil(
    () =>
      browser.execute(() => document.activeElement?.getAttribute('data-testid') === 'entry-amount'),
    { timeout: 5_000, timeoutMsg: 'The amount field is not focused' },
  );
});

When(/^I enter an amount of "([^"]+)" and a note of "([^"]+)"$/, async (amount: string, note: string) => {
  await setAmount(amount);
  await setField('entry-note', note);
});

When(/^I enter an amount of "([^"]+)"$/, async (amount: string) => {
  await setAmount(amount);
});

When('I save the entry', async () => {
  await (await formField('entry-save')).click();
  // A good save closes the form; a refused one leaves the form and its reason
  // in place for the next step to check.
  await browser.waitUntil(async () => !(await formOpen()) || (await $('[data-testid="entry-error"]').isExisting()), {
    timeout: 10_000,
    timeoutMsg: 'The entry form neither closed nor showed a reason',
  });
});

Then('the entry form is closed', async () => {
  await waitForForm(false);
});

Then(/^"([^"]+)" shows under today with "([^"]+)"$/, async (note: string, amount: string) => {
  await settle();
  const today = shortLabel(localToday());
  try {
    await browser.waitUntil(
      () =>
        browser.execute(
          (day, wantedNote, wantedAmount) => {
            const groups = [...document.querySelectorAll<HTMLElement>('[data-testid="day-group"]')];
            for (const group of groups) {
              const header = group.querySelector('header')?.textContent ?? '';
              if (
                header.includes(day) &&
                group.textContent?.includes(wantedNote) &&
                group.textContent?.includes(wantedAmount)
              ) {
                return true;
              }
            }
            return false;
          },
          today,
          note,
          amount,
        ),
      { timeout: 10_000, timeoutMsg: `${note} with ${amount} did not show under ${today}` },
    );
  } catch (error) {
    const stored = await backend<{ note: string; amountCents: number }[]>('list_entries', {
      month: localToday().slice(0, 7),
    });
    throw new Error(`${(error as Error).message}. Stored: ${JSON.stringify(stored)}`);
  }
});

When('I choose the received kind', async () => {
  await $('[data-testid="entry-kind-received"]').click();
});

Then(/^the category list offers "([^"]+)"$/, async (names: string) => {
  const select = await formField('entry-category');
  const options = await select.$$('option');
  const labels: string[] = [];
  for (const option of options) labels.push((await option.getText()).trim());
  expect(labels).toEqual(names.split(', '));
});

Then('the form has no envelope', async () => {
  expect(await $('[data-testid="entry-envelope"]').isExisting()).toBe(false);
});

When(/^I choose the "([^"]+)" category$/, async (name: string) => {
  const categories = await backend<{ id: number; name: string }[]>('list_categories');
  const wanted = categories.find((item) => item.name === name);
  if (!wanted) throw new Error(`No category called ${name}`);
  await chooseOption('entry-category', String(wanted.id));
});

When(/^I choose the "([^"]+)" envelope$/, async (name: string) => {
  await chooseOption('entry-envelope', name.toLowerCase());
});

Then(/^the envelope is "([^"]+)"$/, async (name: string) => {
  const wanted = name.toLowerCase();
  await browser.waitUntil(async () => (await selectValue('entry-envelope')) === wanted, {
    timeout: 5_000,
    timeoutMsg: `The envelope did not become ${name}`,
  });
});

When('I choose a date one year ahead', async () => {
  const now = new Date();
  const ahead = `${now.getFullYear() + 1}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
  await setField('entry-date', ahead);
});

Then(/^the form says "([^"]+)"$/, async (message: string) => {
  const error = await formField('entry-error');
  expect(await error.getText()).toContain(message);
});

Then('the next-month arrow is disabled', async () => {
  const label = await (await field('month-label')).getText();
  const now = new Date();
  expect(label.trim()).toBe(`${FULL_MONTHS[now.getMonth()]} ${now.getFullYear()}`);
  expect(await $('[data-testid="next-month"]').isEnabled()).toBe(false);
});

Given(/^an entry of "([^"]+)" for "([^"]+)" with the note "([^"]+)"$/, async (amount: string, category: string, note: string) => {
  const categories = await backend<{ id: number; name: string; defaultEnvelope: string | null }[]>('list_categories');
  const wanted = categories.find((item) => item.name === category);
  if (!wanted) throw new Error(`No category called ${category}`);
  await backend('add_entry', {
    input: {
      date: localToday(),
      kind: 'spent',
      envelope: wanted.defaultEnvelope,
      categoryId: wanted.id,
      amountCents: Math.round(Number(amount.replace(/,/g, '')) * 100),
      note,
    },
  });
});

When(/^I filter by the "([^"]+)" envelope$/, async (name: string) => {
  await chooseOption('filter-envelope', name.toLowerCase());
  await settle();
});

When('I filter by all envelopes', async () => {
  await chooseOption('filter-envelope', 'all');
  await settle();
});

When(/^I search for "([^"]+)"$/, async (text: string) => {
  await setField('filter-search', text);
  await settle();
});

Then(/^only "([^"]+)" shows$/, async (note: string) => {
  await browser.waitUntil(
    async () => {
      const rows = await $$('[data-testid="entry-row"]');
      if (rows.length !== 1) return false;
      return (await rows[0].getText()).includes(note);
    },
    { timeout: 5_000, timeoutMsg: `The list did not narrow to ${note}` },
  );
});

When(/^I open the "([^"]+)" entry$/, async (note: string) => {
  await (await rowWith(note)).click();
  await waitForForm(true);
});

When('I ask to delete the entry', async () => {
  await (await formField('entry-delete')).click();
});

Then('the delete question is shown', async () => {
  await $('[data-testid="confirm-dialog"]').waitForDisplayed({ timeout: 5_000 });
});

When('I cancel the delete', async () => {
  await $('[data-testid="confirm-cancel"]').click();
  await browser.waitUntil(
    async () => !(await $('[data-testid="confirm-dialog"]').isDisplayed()),
    { timeout: 5_000, timeoutMsg: 'The delete question stayed open' },
  );
});

When('I confirm the delete', async () => {
  await $('[data-testid="confirm-accept"]').click();
  await waitForForm(false);
});

Then('no entries show', async () => {
  await browser.waitUntil(async () => $('[data-testid="entries-empty"]').isExisting(), {
    timeout: 5_000,
    timeoutMsg: 'The empty state did not show',
  });
});

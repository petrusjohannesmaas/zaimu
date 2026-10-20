import { Given, Then, When } from '@wdio/cucumber-framework';
import { backend, openPage, setField } from './helpers';

const MONTHS = [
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

// "19 October 2026" as "2026-10-19".
function iso(text: string): string {
  const [day, month, year] = text.split(' ');
  const number = MONTHS.indexOf(month) + 1;
  if (!number) throw new Error(`No month called ${month}`);
  return `${year}-${String(number).padStart(2, '0')}-${day.padStart(2, '0')}`;
}

function cents(amount: string): number {
  return Math.round(Number(amount.replace(/,/g, '')) * 100);
}

Given(/^it is (.+)$/, async (text: string) => {
  const date = iso(text);
  await backend('e2e_set_today', { date });
  await browser.execute((day) => {
    window.__zaimuToday = day;
  }, date);
  // Screens read today when they mount, so open the Overview again after the
  // day changes rather than leaving the old date on screen.
  await openPage('Entries');
  await openPage('Overview');
});

Given(/^an entry on (.+) of "([^"]+)" for "([^"]+)"$/, async (day: string, amount: string, category: string) => {
  const categories = await backend<{ id: number; name: string; defaultEnvelope: string | null }[]>('list_categories');
  const wanted = categories.find((item) => item.name === category);
  if (!wanted) throw new Error(`No category called ${category}`);
  await backend('add_entry', {
    input: {
      date: iso(day),
      kind: 'spent',
      envelope: wanted.defaultEnvelope,
      categoryId: wanted.id,
      amountCents: cents(amount),
      note: `Entry on ${day}`,
    },
  });
});

When('I open the streak calendar', async () => {
  await (await $('[data-testid="overview-streak"]')).click();
  await $('[data-testid="streak-dialog"]').waitForDisplayed({ timeout: 10_000 });
});

When(/^I mark (.+) as nothing spent$/, async (day: string) => {
  const cell = await $(`[data-testid="streak-day-${iso(day)}"]`);
  await cell.waitForDisplayed({ timeout: 10_000 });
  await cell.click();
});

Then(/^the (.+) calendar day is marked nothing spent$/, async (day: string) => {
  const cell = await $(`[data-testid="streak-day-${iso(day)}"]`);
  await browser.waitUntil(async () => (await cell.getAttribute('data-quiet')) === 'true', {
    timeout: 10_000,
    timeoutMsg: `${day} was not marked as nothing spent`,
  });
});

Then(/^the streak shows "([^"]+)"$/, async (count: string) => {
  await browser.waitUntil(
    async () => (await (await $('[data-testid="streak-count"]')).getText()).trim() === count,
    { timeout: 10_000, timeoutMsg: `The streak did not become ${count}` },
  );
});

Then(/^the longest streak is "([^"]+)"$/, async (text: string) => {
  await browser.waitUntil(
    async () => (await (await $('[data-testid="streak-longest"]')).getText()).includes(text),
    { timeout: 10_000, timeoutMsg: `The longest streak did not show ${text}` },
  );
});

When(/^I enter a date of "([^"]+)"$/, async (text: string) => {
  await setField('entry-form', 'entry-date', iso(text));
});

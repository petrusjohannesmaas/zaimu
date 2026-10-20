import { Given, Then, When } from '@wdio/cucumber-framework';
import { backend, gone, setField } from './helpers';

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

// "3 October 2026" as "2026-10-03".
function iso(text: string): string {
  const [day, month, year] = text.split(' ');
  const number = MONTHS.indexOf(month) + 1;
  if (!number) throw new Error(`No month called ${month}`);
  return `${year}-${String(number).padStart(2, '0')}-${day.padStart(2, '0')}`;
}

// "September 2026" as "2026-09".
function monthIso(text: string): string {
  const [month, year] = text.split(' ');
  const number = MONTHS.indexOf(month) + 1;
  if (!number) throw new Error(`No month called ${month}`);
  return `${year}-${String(number).padStart(2, '0')}`;
}

async function openForm() {
  await (await $('[data-testid="reflection-open"]')).waitForDisplayed({ timeout: 10_000 });
  await $('[data-testid="reflection-open"]').click();
  await $('[data-testid="reflection-form"]').waitForDisplayed({ timeout: 10_000 });
}

async function saveForm() {
  await $('[data-testid="reflection-save"]').click();
  await browser.waitUntil(() => gone('reflection-form'), {
    timeout: 10_000,
    timeoutMsg: 'The reflection form did not close',
  });
}

Given(/^a reflection for "([^"]+)" of "([^"]+)"$/, async (month: string, text: string) => {
  await backend('save_reflection', { month: monthIso(month), text });
});

When(/^I write a reflection "([^"]+)"$/, async (text: string) => {
  await openForm();
  await setField('reflection-form', 'reflection-input', text);
  await saveForm();
});

When(/^I edit the reflection to "([^"]+)"$/, async (text: string) => {
  await openForm();
  await setField('reflection-form', 'reflection-input', text);
  await saveForm();
});

Then(/^the reflection card asks about "([^"]+)"$/, async (month: string) => {
  await browser.waitUntil(
    async () => {
      const heading = await $('[data-testid="reflection-heading"]');
      return (await heading.isExisting()) && (await heading.getText()).includes(month);
    },
    { timeout: 10_000, timeoutMsg: `The reflection card did not ask about ${month}` },
  );
});

Then(/^the reflection card shows "([^"]+)"$/, async (text: string) => {
  await browser.waitUntil(
    async () => {
      const body = await $('[data-testid="reflection-card-text"]');
      return (await body.isExisting()) && (await body.getText()).includes(text);
    },
    { timeout: 10_000, timeoutMsg: `The reflection card did not show ${text}` },
  );
});

Then('there is no reflection card', async () => {
  await browser.waitUntil(() => gone('reflection-card'), {
    timeout: 10_000,
    timeoutMsg: 'The reflection card stayed on screen',
  });
});

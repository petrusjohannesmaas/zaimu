import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Then, When } from '@wdio/cucumber-framework';
import { openPage, settle } from './helpers';

function exportedPath(name: string): string {
  const dir = process.env.ZAIMU_E2E_DIR;
  if (!dir) throw new Error('ZAIMU_E2E_DIR is not set');
  return join(dir, name);
}

function rows(name: string): string[] {
  const text = readFileSync(exportedPath(name), 'utf8');
  return text.split('\n').filter((line) => line.trim() !== '');
}

When('I open Settings, Data', async () => {
  await openPage('Settings');
  await $('nav[aria-label="Settings sections"]').$('//button[normalize-space()="Data"]').click();
  await $('[data-testid="export-month"]').waitForDisplayed({ timeout: 10_000 });
});

When(/^I export (this month|all entries) to "([^"]+)"$/, async (scope: string, name: string) => {
  await browser.execute((path) => {
    window.__zaimuSavePath = path;
  }, exportedPath(name));
  const button = scope === 'this month' ? 'export-month' : 'export-all';
  await $(`[data-testid="${button}"]`).click();
  await $('[data-testid="export-status"]').waitForDisplayed({ timeout: 10_000 });
  await settle();
});

Then(/^the exported file "([^"]+)" has (\d+) entr(?:y|ies)$/, async (name: string, count: string) => {
  // One header line, then one line per entry. The fixture notes have no line
  // breaks of their own.
  expect(rows(name).length - 1).toBe(Number(count));
});

Then(/^the exported file "([^"]+)" has the columns "([^"]+)"$/, async (name: string, columns: string) => {
  expect(rows(name)[0]).toBe(columns);
});

Then(
  /^the exported file "([^"]+)" lists the note "([^"]+)" with the amount "([^"]+)"$/,
  async (name: string, note: string, amount: string) => {
    const line = rows(name).find((row) => row.includes(note) && row.includes(`,${amount},`));
    if (!line) throw new Error(`No row in ${name} has ${note} with ${amount}`);
  },
);

Then(/^the exported file "([^"]+)" does not list "([^"]+)"$/, async (name: string, text: string) => {
  expect(rows(name).some((row) => row.includes(text))).toBe(false);
});

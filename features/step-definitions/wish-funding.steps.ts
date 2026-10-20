import { Then, When } from '@wdio/cucumber-framework';
import { gone, openPage, settle } from './helpers';

async function activeCard(title: string) {
  const cards = await $$('[data-testid="wish-card"]');
  for (const card of cards) {
    const heading = await card.$('[data-testid="wish-title"]');
    if ((await heading.getText()).trim() === title) return card;
  }
  throw new Error(`No wish card called ${title}`);
}

async function boughtCard(title: string) {
  const cards = await $$('[data-testid="bought-wish"]');
  for (const card of cards) {
    const heading = await card.$('[data-testid="bought-title"]');
    if ((await heading.getText()).trim() === title) return card;
  }
  throw new Error(`No bought wish called ${title}`);
}

async function saveBuyForm() {
  const clicked = await browser.execute(() => {
    const forms = [...document.querySelectorAll<HTMLElement>('[data-testid="buy-form"]')].filter(
      (form) => form.getClientRects().length > 0,
    );
    const button = forms.at(-1)?.querySelector<HTMLButtonElement>('[data-testid="buy-save"]');
    if (!button) return false;
    button.click();
    return true;
  });
  if (!clicked) throw new Error('No buy form is open');
  await browser.waitUntil(() => gone('buy-form'), { timeout: 20_000, timeoutMsg: 'The buy form did not close' });
  await settle();
}

When(/^I click Bought on "([^"]+)"$/, async (title: string) => {
  const card = await activeCard(title);
  await (await card.$('[data-testid="wish-bought"]')).click();
  await $('[data-testid="buy-form"]').waitForDisplayed({ timeout: 10_000 });
});

Then(/^the buy form shows "([^"]+)"$/, async (message: string) => {
  await browser.waitUntil(async () => (await (await $('[data-testid="buy-form"]')).getText()).includes(message), {
    timeout: 10_000,
    timeoutMsg: `The buy form did not show ${message}`,
  });
});

When('I save the bought wish', async () => {
  await saveBuyForm();
});

Then(/^the wishlist shows "([^"]+)" under Bought$/, async (title: string) => {
  await browser.waitUntil(
    async () => {
      try {
        await boughtCard(title);
        return true;
      } catch {
        return false;
      }
    },
    { timeout: 15_000, timeoutMsg: `Bought did not show ${title}` },
  );
});

Then(/^the "([^"]+)" entry shows a star$/, async (title: string) => {
  await openPage('Entries');
  await browser.waitUntil(
    () =>
      browser.execute((wanted) => {
        const rows = [...document.querySelectorAll<HTMLElement>('[data-testid="entry-row"]')];
        return rows.some(
          (row) => row.textContent?.includes(wanted) && row.querySelector('[data-testid="entry-star"]') !== null,
        );
      }, title),
    { timeout: 10_000, timeoutMsg: `The ${title} entry did not show a star` },
  );
});

Then(/^the "([^"]+)" entry keeps its star$/, async (title: string) => {
  await openPage('Entries');
  await browser.waitUntil(
    () =>
      browser.execute((wanted) => {
        const rows = [...document.querySelectorAll<HTMLElement>('[data-testid="entry-row"]')];
        return rows.some(
          (row) => row.textContent?.includes(wanted) && row.querySelector('[data-testid="entry-star"]') !== null,
        );
      }, title),
    { timeout: 10_000, timeoutMsg: `The ${title} entry lost its star` },
  );
});

Then(/^the wish celebration says "([^"]+)"$/, async (message: string) => {
  await $('[data-testid="wish-celebration"]').waitForDisplayed({ timeout: 15_000 });
  expect((await $('[data-testid="wish-celebration-text"]').getText()).trim()).toBe(message);
});

Then('the Wishlist icon shows a dot', async () => {
  await browser.waitUntil(async () => $('[data-testid="wishlist-dot"]').isExisting(), {
    timeout: 10_000,
    timeoutMsg: 'The Wishlist icon did not show a dot',
  });
});

When('I close the wish celebration', async () => {
  await $('[data-testid="wish-celebration-close"]').click();
  await browser.waitUntil(() => gone('wish-celebration'), {
    timeout: 5_000,
    timeoutMsg: 'The wish celebration stayed open',
  });
});

Then(/^the "([^"]+)" card says "([^"]+)"$/, async (title: string, message: string) => {
  const card = await activeCard(title);
  await browser.waitUntil(async () => (await card.getText()).includes(message), {
    timeout: 10_000,
    timeoutMsg: `The ${title} card did not say ${message}`,
  });
});

When(/^I put the wish "([^"]+)" back$/, async (title: string) => {
  const card = await boughtCard(title);
  await (await card.$('[data-testid="put-back"]')).click();
  await $('[data-testid="confirm-dialog"]').waitForDisplayed({ timeout: 5_000 });
});

When('I confirm the put back', async () => {
  await $('[data-testid="confirm-accept"]').click();
  await browser.waitUntil(() => gone('confirm-dialog'), {
    timeout: 5_000,
    timeoutMsg: 'The put back confirmation stayed open',
  });
  await settle();
});

When(/^I give the wish "([^"]+)" away$/, async (title: string) => {
  const card = await boughtCard(title);
  await (await card.$('[data-testid="give-away"]')).click();
  await browser.waitUntil(
    async () => {
      try {
        await boughtCard(title);
        return false;
      } catch {
        return true;
      }
    },
    { timeout: 15_000, timeoutMsg: `${title} did not leave Bought` },
  );
});

Then('the wishlist has no bought wishes', async () => {
  await browser.waitUntil(async () => !(await $('[data-testid="bought-wish"]').isExisting()), {
    timeout: 5_000,
    timeoutMsg: 'The wishlist still shows a bought wish',
  });
});

Then(/^the carousel headline is "([^"]+)"$/, async (text: string) => {
  await browser.waitUntil(async () => (await (await $('[data-testid="carousel-headline"]')).getText()).trim() === text, {
    timeout: 10_000,
    timeoutMsg: `The carousel headline was not ${text}`,
  });
});

Then(/^the Top wish shows "([^"]+)"$/, async (text: string) => {
  await browser.waitUntil(async () => (await (await $('[data-testid="carousel"]')).getText()).includes(text), {
    timeout: 10_000,
    timeoutMsg: `The Top wish did not show ${text}`,
  });
});

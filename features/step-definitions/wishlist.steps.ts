import { Given, Then, When } from '@wdio/cucumber-framework';
import { backend, settle } from './helpers';

function cents(amount: string): number {
  return Math.round(Number(amount.replace(/,/g, '')) * 100);
}

async function setField(testid: string, value: string) {
  await browser.waitUntil(
    () =>
      browser.execute((id) => {
        const forms = [...document.querySelectorAll<HTMLElement>('[data-testid="wish-form"]')].filter(
          (form) => form.getClientRects().length > 0,
        );
        return forms.at(-1)?.querySelector(`[data-testid="${id}"]`) !== null;
      }, testid),
    { timeout: 10_000, timeoutMsg: `No visible wish form has a ${testid} field` },
  );
  await browser.execute(
    (id, wanted) => {
      // A closing dialog can stay in the DOM for a moment, so write to the
      // visible form, not the first match.
      const forms = [...document.querySelectorAll<HTMLElement>('[data-testid="wish-form"]')].filter(
        (form) => form.getClientRects().length > 0,
      );
      const scope: ParentNode = forms.at(-1) ?? document;
      const input = scope.querySelector<HTMLElement>(`[data-testid="${id}"]`) as HTMLInputElement | null;
      if (!input) throw new Error(`No field called ${id}`);
      input.value = wanted;
      input.dispatchEvent(new Event('input', { bubbles: true }));
      input.dispatchEvent(new Event('change', { bubbles: true }));
    },
    testid,
    value,
  );
  await browser.waitUntil(
    () =>
      browser.execute((id, wanted) => {
        const forms = [...document.querySelectorAll<HTMLElement>('[data-testid="wish-form"]')].filter(
          (form) => form.getClientRects().length > 0,
        );
        const input = forms.at(-1)?.querySelector<HTMLInputElement>(`[data-testid="${id}"]`);
        return input?.value === wanted;
      }, testid, value),
    { timeout: 5_000, timeoutMsg: `The ${testid} field did not take ${value}` },
  );
}

async function visibleForm() {
  const forms = await $$('[data-testid="wish-form"]');
  for (const form of forms) {
    if (await form.isDisplayed()) return form;
  }
  return null;
}

async function saveVisibleWish() {
  const form = await visibleForm();
  if (!form) throw new Error('No wish form is open');
  await (await form.$('[data-testid="wish-save"]')).click();
}

async function wishCard(title: string) {
  const cards = await $$('[data-testid="wish-card"]');
  for (const card of cards) {
    const heading = await card.$('[data-testid="wish-title"]');
    if ((await heading.getText()).trim() === title) return card;
  }
  throw new Error(`No wish card called ${title}`);
}

async function formClosed() {
  try {
    await browser.waitUntil(async () => (await visibleForm()) === null, {
      timeout: 10_000,
      timeoutMsg: 'The wish form did not close',
    });
  } catch (error) {
    const form = await visibleForm();
    const reason = form ? await form.$('[data-testid="wish-error"]') : null;
    if (reason && (await reason.isExisting())) throw new Error(`The wish form stayed open: ${await reason.getText()}`);
    throw error;
  }
}

async function addWish(title: string, price: string) {
  await $('[data-testid="add-wish"]').click();
  await $('[data-testid="wish-form"]').waitForDisplayed({ timeout: 10_000 });
  await setField('wish-title', title);
  await setField('wish-price', price);
  await saveVisibleWish();
  await formClosed();
  await settle();
}

Given(/^a wish called "([^"]+)" costing "([^"]+)"$/, async (title: string, price: string) => {
  await backend('add_wish', { input: { title, priceCents: cents(price), url: '', note: '' } });
});

When('I start adding a wish', async () => {
  await $('[data-testid="add-wish"]').click();
  await $('[data-testid="wish-form"]').waitForDisplayed({ timeout: 10_000 });
});

When(/^I enter the wish "([^"]+)" costing "([^"]+)"$/, async (title: string, price: string) => {
  await setField('wish-title', title);
  await setField('wish-price', price);
});

When(/^I give it the link "([^"]+)"$/, async (link: string) => {
  await setField('wish-link', link);
});

When(/^I give it the note "([^"]+)"$/, async (note: string) => {
  await setField('wish-note', note);
});

When('I save the wish', async () => {
  await saveVisibleWish();
  await browser.waitUntil(
    async () => (await visibleForm()) === null || (await (await visibleForm())!.$('[data-testid="wish-error"]').isExisting()),
    { timeout: 10_000, timeoutMsg: 'The wish form neither closed nor showed a reason' },
  );
});

When(/^I add a wish called "([^"]+)" costing "([^"]+)"$/, async (title: string, price: string) => {
  await addWish(title, price);
});

When(/^I drag "([^"]+)" above "([^"]+)"$/, async (moving: string, target: string) => {
  const targetCard = await wishCard(target);
  const location = await targetCard.getLocation();
  const size = await targetCard.getSize();
  await browser.execute(
    (movingTitle, x, y) => {
      const cards = [...document.querySelectorAll<HTMLElement>('[data-testid="wish-card"]')];
      const card = cards.find(
        (item) => item.querySelector('[data-testid="wish-title"]')?.textContent?.trim() === movingTitle,
      );
      const handle = card?.querySelector<HTMLElement>('[data-testid="wish-drag"]');
      if (!handle) throw new Error(`No drag handle for ${movingTitle}`);
      const options = { bubbles: true, pointerId: 1, clientX: x, clientY: y };
      handle.dispatchEvent(new PointerEvent('pointerdown', options));
      window.dispatchEvent(new PointerEvent('pointermove', options));
      window.dispatchEvent(new PointerEvent('pointerup', options));
    },
    moving,
    Math.round(location.x + size.width / 2),
    Math.round(location.y + size.height / 2),
  );
  await settle();
});

When(/^I delete the wish "([^"]+)"$/, async (title: string) => {
  const card = await wishCard(title);
  await (await card.$('[data-testid="wish-delete"]')).click();
  await $('[data-testid="confirm-dialog"]').waitForDisplayed({ timeout: 5_000 });
});

When('I confirm the wish delete', async () => {
  await $('[data-testid="confirm-accept"]').click();
  await browser.waitUntil(async () => !(await $('[data-testid="confirm-dialog"]').isExisting()), {
    timeout: 5_000,
    timeoutMsg: 'The delete confirmation stayed open',
  });
  await settle();
});

Then('the wishlist asks for a first wish', async () => {
  await $('[data-testid="wish-empty"]').waitForDisplayed({ timeout: 10_000 });
});

Then(/^the wishlist order is "([^"]+)"$/, async (order: string) => {
  const wanted = order.split(',').map((title) => title.trim());
  await browser.waitUntil(
    async () => {
      const cards = await $$('[data-testid="wish-card"]');
      const titles: string[] = [];
      for (const card of cards) titles.push((await (await card.$('[data-testid="wish-title"]')).getText()).trim());
      return titles.join(',') === wanted.join(',');
    },
    { timeout: 10_000, timeoutMsg: `The wishlist did not show the order ${order}` },
  );
});

Then(
  /^Add wish is disabled and says "([^"]+)"$/,
  async (message: string) => {
    expect(await $('[data-testid="add-wish"]').isEnabled()).toBe(false);
    expect((await $('[data-testid="wish-limit"]').getText()).trim()).toBe(message);
  },
);

Then(/^the wish fund shows "([^"]+)"$/, async (amount: string) => {
  await browser.waitUntil(async () => (await (await $('[data-testid="wishlist-fund"]')).getText()).trim() === amount, {
    timeout: 10_000,
    timeoutMsg: `The wish fund did not show ${amount}`,
  });
});

Then(/^"([^"]+)" holds "([^"]+)"$/, async (title: string, amount: string) => {
  const card = await wishCard(title);
  await browser.waitUntil(async () => (await (await card.$('[data-testid="wish-allocated"]')).getText()).trim() === amount, {
    timeout: 10_000,
    timeoutMsg: `${title} did not hold ${amount}`,
  });
});

Then(/^the wishlist no longer lists "([^"]+)"$/, async (title: string) => {
  await browser.waitUntil(
    async () => {
      try {
        await wishCard(title);
        return false;
      } catch {
        return true;
      }
    },
    { timeout: 10_000, timeoutMsg: `The wishlist still lists ${title}` },
  );
});

Then(/^the wish form says "([^"]+)"$/, async (message: string) => {
  const error = await $('[data-testid="wish-error"]');
  await error.waitForDisplayed({ timeout: 5_000 });
  expect(await error.getText()).toContain(message);
});

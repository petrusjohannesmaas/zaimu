import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Then, When } from '@wdio/cucumber-framework';
import { backend, gone, setField, settle } from './helpers';

const FIXTURE = join(process.cwd(), 'features/fixtures/wish-photo.png');

let remembered: string | null = null;

async function wishCard(title: string) {
  const cards = await $$('[data-testid="wish-card"]');
  for (const card of cards) {
    const heading = await card.$('[data-testid="wish-title"]');
    if ((await heading.getText()).trim() === title) return card;
  }
  throw new Error(`No wish card called ${title}`);
}

async function saveVisibleWish() {
  const clicked = await browser.execute(() => {
    const forms = [...document.querySelectorAll<HTMLElement>('[data-testid="wish-form"]')].filter(
      (form) => form.getClientRects().length > 0,
    );
    const button = forms.at(-1)?.querySelector<HTMLButtonElement>('[data-testid="wish-save"]');
    if (!button) return false;
    button.click();
    return true;
  });
  if (!clicked) throw new Error('No wish form is open');
  await browser.waitUntil(() => gone('wish-form'), {
    timeout: 20_000,
    timeoutMsg: 'The wish form did not close',
  });
  await settle();
}

async function originalPath(): Promise<string> {
  const wishes = await backend<{ id: number }[]>('list_wishes');
  if (wishes.length === 0) throw new Error('No wish is on the list');
  const dir = process.env.ZAIMU_E2E_DIR;
  if (!dir) throw new Error('ZAIMU_E2E_DIR is not set');
  return join(dir, 'images', `${wishes[0].id}.jpg`);
}

function digest(path: string): string {
  return createHash('sha256').update(readFileSync(path)).digest('hex');
}

When(/^I edit the wish "([^"]+)"$/, async (title: string) => {
  const card = await wishCard(title);
  await (await card.$('[data-testid="wish-edit"]')).click();
  await $('[data-testid="wish-form"]').waitForDisplayed({ timeout: 10_000 });
});

When('I choose the test image', async () => {
  await browser.execute((path) => {
    window.__zaimuImagePath = path;
  }, FIXTURE);
  await $('[data-testid="wish-choose-image"]').click();
  await $('[data-testid="image-cropper"]').waitForDisplayed({ timeout: 15_000 });
  await settle();
});

Then('the image cropper is shown', async () => {
  expect(await $('[data-testid="image-cropper"]').isDisplayed()).toBe(true);
  expect(await $('[data-testid="crop-square"]').isDisplayed()).toBe(true);
});

When('I make the crop smaller', async () => {
  // The image may still be loading, and the square only exists once its size
  // is known.
  await browser.waitUntil(
    () =>
      browser.execute(() => {
        const square = document.querySelector<HTMLElement>('[data-testid="crop-square"]');
        const zoom = document.querySelector<HTMLInputElement>('[data-testid="crop-zoom"]');
        return Boolean(square && square.getBoundingClientRect().width > 0 && zoom && !zoom.disabled);
      }),
    { timeout: 15_000, timeoutMsg: 'The crop square did not appear' },
  );
  const before = await browser.execute(() => ({
    value: document.querySelector<HTMLInputElement>('[data-testid="crop-zoom"]')?.value,
    width: document.querySelector<HTMLElement>('[data-testid="crop-square"]')?.getBoundingClientRect().width,
  }));
  await browser.execute(() => {
    const zoom = document.querySelector<HTMLInputElement>('[data-testid="crop-zoom"]');
    if (!zoom) throw new Error('No crop zoom control');
    zoom.value = '60';
    zoom.dispatchEvent(new Event('input', { bubbles: true }));
    zoom.dispatchEvent(new Event('change', { bubbles: true }));
  });
  await browser.waitUntil(
    () =>
      browser.execute(() => {
        const zoom = document.querySelector<HTMLInputElement>('[data-testid="crop-zoom"]');
        const square = document.querySelector<HTMLElement>('[data-testid="crop-square"]');
        return zoom?.value === '60' && (square?.getBoundingClientRect().width ?? 0) > 0;
      }),
    {
      timeout: 5_000,
      timeoutMsg: `The crop did not zoom to 60% (before ${JSON.stringify(before)})`,
    },
  );
});

When('I remember the original image', async () => {
  remembered = digest(await originalPath());
});

Then('the wish card shows an image', async () => {
  await browser.waitUntil(
    async () => {
      const image = await $('[data-testid="wish-image"]');
      if (!(await image.isExisting())) return false;
      const thumb = await image.$('[data-testid="wish-thumb"]');
      return thumb.isExisting();
    },
    { timeout: 15_000, timeoutMsg: 'The wish card did not show an image' },
  );
});

Then('the original image is unchanged', async () => {
  if (!remembered) throw new Error('No original image was remembered');
  expect(digest(await originalPath())).toBe(remembered);
});

When('I open the wish image', async () => {
  await $('[data-testid="wish-image"]').click();
  await $('[data-testid="image-preview-img"]').waitForDisplayed({ timeout: 10_000 });
});

Then('the full image is shown', async () => {
  const image = await $('[data-testid="image-preview-img"]');
  expect(await image.isDisplayed()).toBe(true);
  const width = await browser.execute(() => {
    const picture = document.querySelector<HTMLImageElement>('[data-testid="image-preview-img"]');
    return picture?.naturalWidth ?? 0;
  });
  expect(width).toBeGreaterThan(0);
});

When('I press Escape', async () => {
  await browser.keys(['Escape']);
});

Then('the full image is closed', async () => {
  await browser.waitUntil(() => gone('image-preview'), {
    timeout: 5_000,
    timeoutMsg: 'The full image stayed open',
  });
});

import { Given, Then, When } from '@wdio/cucumber-framework';
import { CAROUSEL_INTERVAL_MS } from '../../src/lib/carousel';
import { backend, settle } from './helpers';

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

function monthLabel(offset: number): string {
  const now = new Date();
  const date = new Date(now.getFullYear(), now.getMonth() + offset, 1);
  return `${FULL_MONTHS[date.getMonth()]} ${date.getFullYear()}`;
}

// The fifteenth of last month is always a real past day, whatever today is.
function previousMonthDay(): string {
  const now = new Date();
  const date = new Date(now.getFullYear(), now.getMonth() - 1, 15);
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-15`;
}

// A day before today that stays inside the current month, so the chart shows
// two days without falling out of the month on the first.
function earlierThisMonthDay(): string {
  const now = new Date();
  const day = now.getDate() > 1 ? now.getDate() - 1 : 1;
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(day)}`;
}

async function addSpent(date: string, amount: string, category: string, note: string) {
  const categories = await backend<{ id: number; name: string; defaultEnvelope: string | null }[]>('list_categories');
  const wanted = categories.find((item) => item.name === category);
  if (!wanted) throw new Error(`No category called ${category}`);
  await backend('add_entry', {
    input: {
      date,
      kind: 'spent',
      envelope: wanted.defaultEnvelope,
      categoryId: wanted.id,
      amountCents: Math.round(Number(amount.replace(/,/g, '')) * 100),
      note,
    },
  });
}

Given(
  /^an entry earlier this month of "([^"]+)" for "([^"]+)" with the note "([^"]+)"$/,
  async (amount: string, category: string, note: string) => {
    await addSpent(earlierThisMonthDay(), amount, category, note);
  },
);

async function monthText(): Promise<string> {
  return (await (await $('[data-testid="overview-month"]')).getText()).trim();
}

let pausedSlide = '';

Given(
  /^an entry last month of "([^"]+)" for "([^"]+)" with the note "([^"]+)"$/,
  async (amount: string, category: string, note: string) => {
    await addSpent(previousMonthDay(), amount, category, note);
  },
);

Then('the overview shows the empty-month slide', async () => {
  await browser.waitUntil(
    async () => {
      const carousel = await $('[data-testid="carousel"]');
      if (!(await carousel.isExisting())) return false;
      return (await carousel.getAttribute('data-slide')) === 'empty' && (await carousel.getText()).includes('Nothing logged for');
    },
    { timeout: 10_000, timeoutMsg: 'The empty-month slide did not show' },
  );
});

Then(/^the overview chart total is "([^"]+)"$/, async (amount: string) => {
  await browser.waitUntil(async () => (await (await $('[data-testid="chart-total"]')).getText()).trim() === amount, {
    timeout: 10_000,
    timeoutMsg: `The chart total did not become ${amount}`,
  });
});

Then(/^the overview donut total is "([^"]+)"$/, async (amount: string) => {
  await browser.waitUntil(async () => (await (await $('[data-testid="donut-total"]')).getText()).trim() === amount, {
    timeout: 10_000,
    timeoutMsg: `The donut total did not become ${amount}`,
  });
});

Then(/^the overview top categories are "([^"]+)"$/, async (names: string) => {
  const wanted = names.split(', ');
  await browser.waitUntil(
    () =>
      browser.execute((expected) => {
        const items = [...document.querySelectorAll<HTMLElement>('[data-testid="top-categories"] li')];
        return items.length === expected.length && expected.every((name, index) => items[index].textContent?.includes(name));
      }, wanted),
    { timeout: 10_000, timeoutMsg: `The top categories did not become ${names}` },
  );
});

Then(/^the overview lists the newest five entries as "([^"]+)"$/, async (notes: string) => {
  const wanted = notes.split(', ');
  await browser.waitUntil(
    () =>
      browser.execute((expected) => {
        const rows = [...document.querySelectorAll<HTMLElement>('[data-testid="recent-entry"]')];
        return rows.length === 5 && expected.every((note, index) => rows[index].textContent?.includes(note));
      }, wanted),
    { timeout: 10_000, timeoutMsg: `The recent list did not show ${notes}` },
  );
});

When('I ask to view all entries', async () => {
  await $('[data-testid="view-all-entries"]').click();
});

Then('the overview shows this month', async () => {
  const wanted = monthLabel(0);
  await browser.waitUntil(async () => (await monthText()) === wanted, {
    timeout: 5_000,
    timeoutMsg: `The overview did not show ${wanted}`,
  });
});

Then('the overview shows last month', async () => {
  const wanted = monthLabel(-1);
  await browser.waitUntil(async () => (await monthText()) === wanted, {
    timeout: 10_000,
    timeoutMsg: `The overview did not show ${wanted}`,
  });
});

Then("the overview's next-month arrow is disabled", async () => {
  expect(await $('[data-testid="overview-next-month"]').isEnabled()).toBe(false);
});

When('I go back one month on the overview', async () => {
  const before = await monthText();
  await $('[data-testid="overview-previous-month"]').click();
  await browser.waitUntil(async () => (await monthText()) !== before, {
    timeout: 5_000,
    timeoutMsg: 'The overview did not move back a month',
  });
  await settle();
});

When('I go forward one month on the overview', async () => {
  const before = await monthText();
  await $('[data-testid="overview-next-month"]').click();
  await browser.waitUntil(async () => (await monthText()) !== before, {
    timeout: 5_000,
    timeoutMsg: 'The overview did not move forward a month',
  });
  await settle();
});

Then('the carousel shows the Spent slide', async () => {
  await browser.waitUntil(async () => (await (await $('[data-testid="carousel"]')).getAttribute('data-slide')) === 'spent', {
    timeout: 10_000,
    timeoutMsg: 'The carousel did not show the Spent slide',
  });
});

When('I hover over the carousel', async () => {
  const carousel = await $('[data-testid="carousel"]');
  pausedSlide = (await carousel.getAttribute('data-slide')) ?? '';
  await carousel.moveTo();
  // WebKitGTK's driver moves the pointer without sending the enter event a
  // real hover sends, so send the event the card listens for.
  await browser.execute(() => {
    document.querySelector('[data-testid="carousel"]')?.dispatchEvent(new MouseEvent('mouseenter'));
  });
  await browser.waitUntil(
    async () => (await $('[data-testid="carousel"]').getAttribute('data-paused')) === 'true',
    { timeoutMsg: 'the carousel never reported paused' },
  );
});

Then('the carousel stays on the same slide', async () => {
  await browser.pause(CAROUSEL_INTERVAL_MS + 1_000);
  expect(await $('[data-testid="carousel"]').getAttribute('data-slide')).toBe(pausedSlide);
});

When('I move the pointer off the carousel', async () => {
  await $('[data-testid="overview-month"]').moveTo();
  await browser.execute(() => {
    document.querySelector('[data-testid="carousel"]')?.dispatchEvent(new MouseEvent('mouseleave'));
  });
});

Then('the carousel moves to the next slide', async () => {
  await browser.waitUntil(async () => (await (await $('[data-testid="carousel"]')).getAttribute('data-slide')) !== pausedSlide, {
    timeout: 9_000,
    timeoutMsg: 'The carousel did not start moving again',
  });
});

When('I click Add entry on Home', async () => {
  await (await $('[data-testid="overview-add-entry"]')).click();
});

Then(/^"([^"]+)" shows in Recent entries$/, async (note: string) => {
  await browser.waitUntil(
    () =>
      browser.execute((wanted) => {
        const rows = [...document.querySelectorAll<HTMLElement>('[data-testid="recent-entry"]')];
        return rows.some((row) => row.textContent?.includes(wanted));
      }, note),
    { timeout: 10_000, timeoutMsg: `${note} did not show in Recent entries` },
  );
});

Then(/^the Home header shows "([^"]+)" and Add entry in one row without overlap$/, async (month: string) => {
  await browser.waitUntil(async () => (await monthText()) === month, {
    timeout: 10_000,
    timeoutMsg: `The Home header did not show ${month}`,
  });
  await $('[data-testid="overview-add-entry"]').waitForDisplayed({ timeout: 10_000 });
  const boxes = await browser.execute(() => {
    const header = document.querySelector('[data-testid="home-header"]');
    if (!header) throw new Error('No Home header');
    const leaves = [
      header.querySelector('h1'),
      ...['overview-month', 'overview-add-entry', 'overview-streak', 'theme-toggle', 'profile-menu'].map((id) =>
        header.querySelector(`[data-testid="${id}"]`),
      ),
    ];
    return leaves.map((element, index) => {
      if (!element) throw new Error(`Header item ${index} is missing`);
      const box = element.getBoundingClientRect();
      return { index, top: box.top, bottom: box.bottom, left: box.left, right: box.right };
    });
  });
  // Items of different heights are centred on one line, so one row means one
  // shared vertical centre.
  const centres = boxes.map((box) => (box.top + box.bottom) / 2);
  if (Math.max(...centres) - Math.min(...centres) > 2) {
    throw new Error(`The Home header wraps onto more than one row: ${JSON.stringify(boxes)}`);
  }
  for (let first = 0; first < boxes.length; first += 1) {
    for (let second = first + 1; second < boxes.length; second += 1) {
      const a = boxes[first];
      const b = boxes[second];
      if (a.left < b.right - 0.5 && b.left < a.right - 0.5) {
        throw new Error(`Header items ${first} and ${second} overlap: ${JSON.stringify([a, b])}`);
      }
    }
  }
});

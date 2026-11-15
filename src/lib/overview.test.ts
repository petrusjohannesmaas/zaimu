import { describe, expect, it } from 'vitest';
import type { Entry, MonthSummary } from '$lib/api';
import { carouselSlides, chartPoints, recentEntries } from './overview';

function summary(overrides: Partial<MonthSummary> = {}): MonthSummary {
  return {
    month: '2026-10',
    entryCount: 4,
    spentCents: 12_500,
    receivedCents: 0,
    savedCents: 2_000,
    burnedCents: 0,
    fromSavingsCents: 0,
    wantCents: 5_000,
    surpriseCents: 2_500,
    previousSpentCents: 10_000,
    wantSharePercent: 40,
    surpriseSharePercent: 20,
    topSurpriseCategory: 'Repairs',
    changePercent: 25,
    daily: [
      { day: 1, cumulativeCents: 0 },
      { day: 2, cumulativeCents: 5_000 },
      { day: 3, cumulativeCents: 12_500 },
    ],
    previousDaily: [
      { day: 1, cumulativeCents: 4_000 },
      { day: 2, cumulativeCents: 10_000 },
    ],
    envelopes: [
      { envelope: 'need', cents: 5_000 },
      { envelope: 'want', cents: 5_000 },
      { envelope: 'saving', cents: 2_000 },
      { envelope: 'surprise', cents: 2_500 },
    ],
    topCategories: [
      { name: 'Coffee', icon: 'coffee', cents: 5_000 },
      { name: 'Repairs', icon: 'wrench', cents: 2_500 },
    ],
    ...overrides,
  };
}

describe('carouselSlides', () => {
  it('turns the summary into the month slides', () => {
    const slides = carouselSlides(summary());
    expect(slides.map((slide) => slide.id)).toEqual([
      'spent',
      'wants',
      'saved',
      'surprises',
      'want-share',
      'surprise-share',
      'change',
    ]);
    expect(slides[0].headline).toBe('R125.00');
    expect(slides[1].headline).toBe('R50.00');
    expect(slides[4].headline).toBe('40%');
    expect(slides[5].headline).toBe('20%');
    expect(slides[5].body).toContain('Repairs');
    expect(slides[6].headline).toBe('+25%');
    expect(slides[6].body).toContain('more');
  });

  it('shows one empty-month slide when nothing is logged', () => {
    const slides = carouselSlides(
      summary({
        entryCount: 0,
        spentCents: 0,
        savedCents: 0,
        wantCents: 0,
        surpriseCents: 0,
        previousSpentCents: 0,
        wantSharePercent: null,
        surpriseSharePercent: null,
        topSurpriseCategory: null,
        changePercent: null,
        daily: [],
        previousDaily: [],
        envelopes: [],
        topCategories: [],
      }),
    );
    expect(slides).toHaveLength(1);
    expect(slides[0].id).toBe('empty');
    expect(slides[0].body).toContain('Nothing logged for October 2026');
  });

  it('reads a fall with a minus and an unchanged month as no change', () => {
    expect(carouselSlides(summary({ changePercent: -12 }))[6].headline).toBe('-12%');
    expect(carouselSlides(summary({ changePercent: 0 }))[6].headline).toBe('No change');
    expect(carouselSlides(summary({ changePercent: null }))[6].headline).toBe('First month');
  });

  it('adds the pots and any burn to the Saved slide', () => {
    const slides = carouselSlides(summary({ burnedCents: 70_000, fromSavingsCents: 70_000 }), {
      generalCents: 60_000,
      wishFundCents: 40_000,
    });
    expect(slides[0].body).toBe('Incl. R700.00 from savings');
    expect(slides[2].body).toBe('Savings R600.00 · Wish fund R400.00 · Burned R700.00');
  });

  it('counts a wish purchase as from savings but not as burned', () => {
    const slides = carouselSlides(summary({ burnedCents: 0, fromSavingsCents: 60_000 }), {
      generalCents: 60_000,
      wishFundCents: 40_000,
    });
    expect(slides[0].body).toBe('Incl. R600.00 from savings');
    expect(slides[2].body).toBe('Savings R600.00 · Wish fund R400.00');
  });

  it('starts the wish fund when both pots are empty', () => {
    const slides = carouselSlides(summary(), { generalCents: 0, wishFundCents: 0 });
    expect(slides[2].body).toBe('Starts your wish fund');
  });

  it('says there is no spending when the month holds only income', () => {
    const slides = carouselSlides(
      summary({ spentCents: 0, wantCents: 0, surpriseCents: 0, wantSharePercent: null, surpriseSharePercent: null }),
    );
    expect(slides[4].headline).toBe('No spending');
    expect(slides[5].headline).toBe('No spending');
  });

  it('adds the Top wish slide with its price, progress and days', () => {
    const slides = carouselSlides(summary(), { generalCents: 0, wishFundCents: 40_000 }, {
      id: 1,
      title: 'Bicycle',
      priceCents: 100_000,
      url: '',
      note: '',
      position: 1,
      createdOn: '2026-10-18',
      image: null,
      allocatedCents: 40_000,
      daysOnList: 3,
    }, null);

    expect(slides).toHaveLength(8);
    expect(slides[7].id).toBe('top-wish');
    expect(slides[7].headline).toBe('Bicycle');
    expect(slides[7].body).toBe('R1,000.00 · R400.00 saved');
    expect(slides[7].progressPercent).toBe(40);
    expect(slides[7].daysLabel).toBe('On the list 3 days');
  });
});

describe('chartPoints', () => {
  it('joins both months on the longer day axis', () => {
    const points = chartPoints(summary(), new Date(2026, 10, 15));
    expect(points).toHaveLength(3);
    expect(points[0]).toEqual({ day: 1, current: 0, previous: 4_000 });
    expect(points[2]).toEqual({ day: 3, current: 12_500, previous: null });
  });

  it('stops the current month at today', () => {
    const points = chartPoints(summary(), new Date(2026, 9, 2));
    expect(points.map((point) => point.current)).toEqual([0, 5_000, null]);
    expect(points[2].previous).toBeNull();
    expect(points[0].previous).toBe(4_000);
  });

  it('draws no current line for a month still to come', () => {
    const points = chartPoints(summary(), new Date(2026, 8, 20));
    expect(points.every((point) => point.current === null)).toBe(true);
  });
});

describe('recentEntries', () => {
  it('keeps the five newest', () => {
    const entries = Array.from({ length: 7 }, (_, index) => ({ id: index + 1 }) as unknown as Entry);
    expect(recentEntries(entries).map((entry) => entry.id)).toEqual([1, 2, 3, 4, 5]);
  });
});

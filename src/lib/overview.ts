// Shapes the Overview's month summary into the chart's points and the
// carousel's slides. The Rust side owns the totals; this file only decides
// how they read.
import type { Entry, Envelope, MonthSummary, Pots, Wish } from './api';
import { monthName } from './entries';
import { formatMoney } from './money';

export type SlideImage = 'spent' | 'wants' | 'saved' | 'surprises' | 'insight';

export type CarouselSlide = {
  id: string;
  title: string;
  headline: string;
  body: string;
  image: SlideImage;
  /** A real photo, shown across the left 60% of the slide. */
  photo?: string;
  progressPercent?: number;
  daysLabel?: string;
};

export const ENVELOPE_LABELS: Record<Envelope, string> = {
  need: 'Need',
  want: 'Want',
  saving: 'Saving',
  surprise: 'Surprise',
};

// Fixed per envelope and used only inside the content panel, so they hold in
// both themes and against all nine accents.
export const ENVELOPE_COLOURS: Record<Envelope, string> = {
  need: '#3584e4',
  want: '#e66100',
  saving: '#2ec27e',
  surprise: '#c061cb',
};

export type ChartPoint = {
  day: number;
  current: number | null;
  previous: number | null;
};

/** The two cumulative series on one day axis, long enough for both months. */
export function chartPoints(summary: MonthSummary): ChartPoint[] {
  const days = Math.max(summary.daily.length, summary.previousDaily.length);
  return Array.from({ length: days }, (_, index) => ({
    day: index + 1,
    current: summary.daily[index]?.cumulativeCents ?? null,
    previous: summary.previousDaily[index]?.cumulativeCents ?? null,
  }));
}

/** The newest entries, as Rust returns them, cut to the number the list shows. */
export function recentEntries(entries: Entry[], count = 5): Entry[] {
  return entries.slice(0, count);
}

function wantShareSlide(summary: MonthSummary): CarouselSlide {
  if (summary.wantSharePercent === null) {
    return {
      id: 'want-share',
      title: 'Wants',
      headline: 'No spending',
      body: 'Nothing spent this month yet.',
      image: 'insight',
    };
  }
  return {
    id: 'want-share',
    title: 'Wants',
    headline: `${summary.wantSharePercent}%`,
    body: "of this month's spending went to Wants.",
    image: 'insight',
  };
}

function surpriseShareSlide(summary: MonthSummary): CarouselSlide {
  if (summary.surpriseSharePercent === null) {
    return {
      id: 'surprise-share',
      title: 'Surprises',
      headline: 'No spending',
      body: 'Nothing spent this month yet.',
      image: 'insight',
    };
  }
  return {
    id: 'surprise-share',
    title: 'Surprises',
    headline: `${summary.surpriseSharePercent}%`,
    body: summary.topSurpriseCategory
      ? `of this month's spending. ${summary.topSurpriseCategory} was the top surprise.`
      : "of this month's spending went to Surprises.",
    image: 'insight',
  };
}

function changeSlide(summary: MonthSummary): CarouselSlide {
  if (summary.changePercent === null) {
    return {
      id: 'change',
      title: 'Change',
      headline: 'First month',
      body: 'Nothing spent last month to compare with.',
      image: 'insight',
    };
  }
  if (summary.changePercent === 0) {
    return {
      id: 'change',
      title: 'Change',
      headline: 'No change',
      body: 'Spent the same as last month.',
      image: 'insight',
    };
  }
  return {
    id: 'change',
    title: 'Change',
    headline: `${summary.changePercent > 0 ? '+' : ''}${summary.changePercent}%`,
    body: summary.changePercent > 0 ? 'more than last month.' : 'less than last month.',
    image: 'insight',
  };
}

function spentBody(summary: MonthSummary): string {
  return summary.fromSavingsCents > 0
    ? `This month, incl. ${formatMoney(summary.fromSavingsCents)} from savings.`
    : 'This month.';
}

function savedBody(summary: MonthSummary, pots: Pots): string {
  const empty = pots.generalCents === 0 && pots.wishFundCents === 0;
  let body = empty
    ? 'Every rand counts. Your first saving starts your wish fund.'
    : `Savings ${formatMoney(pots.generalCents)} · Wish fund ${formatMoney(pots.wishFundCents)}`;
  if (summary.burnedCents > 0) body += `${empty ? ' ' : '. '}Burned ${formatMoney(summary.burnedCents)} this month.`;
  return body;
}

/** Every slide the carousel shows for the month, or the empty-month slide. */
export function carouselSlides(
  summary: MonthSummary,
  pots: Pots = { generalCents: 0, wishFundCents: 0 },
  topWish: Wish | null = null,
  topWishPhoto: string | null = null,
): CarouselSlide[] {
  if (summary.entryCount === 0) {
    return [
      {
        id: 'empty',
        title: 'Nothing yet',
        headline: '',
        body: `Nothing logged for ${monthName(summary.month)} yet. Add your first entry when you spend or receive something.`,
        image: 'insight',
      },
    ];
  }
  const slides: CarouselSlide[] = [
    {
      id: 'spent',
      title: 'Spent',
      headline: formatMoney(summary.spentCents),
      body: spentBody(summary),
      image: 'spent',
    },
    {
      id: 'wants',
      title: 'Wants',
      headline: formatMoney(summary.wantCents),
      body: 'On wants this month.',
      image: 'wants',
    },
    {
      id: 'saved',
      title: 'Saved',
      headline: formatMoney(summary.savedCents),
      body: savedBody(summary, pots),
      image: 'saved',
    },
    {
      id: 'surprises',
      title: 'Surprises',
      headline: formatMoney(summary.surpriseCents),
      body: 'On surprises this month.',
      image: 'surprises',
    },
    wantShareSlide(summary),
    surpriseShareSlide(summary),
    changeSlide(summary),
  ];

  if (topWish) {
    slides.push({
      id: 'top-wish',
      title: 'Top wish',
      headline: topWish.title,
      body: `${formatMoney(topWish.priceCents)} · ${formatMoney(topWish.allocatedCents)} saved`,
      image: 'insight',
      photo: topWishPhoto ?? undefined,
      progressPercent: Math.min(100, Math.round((topWish.allocatedCents / topWish.priceCents) * 100)),
      daysLabel: `On the list ${topWish.daysOnList} ${topWish.daysOnList === 1 ? 'day' : 'days'}`,
    });
  }
  return slides;
}

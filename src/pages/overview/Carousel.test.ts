import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/svelte';
import { CAROUSEL_INTERVAL_MS } from '$lib/carousel';
import type { CarouselSlide } from '$lib/overview';
import Carousel from './Carousel.svelte';

const slides: CarouselSlide[] = [
  { id: 'spent', title: 'Spent', headline: 'R150.00', body: 'This month.', image: 'spent' },
  { id: 'wants', title: 'Wants', headline: 'R50.00', body: 'On wants this month.', image: 'wants' },
  { id: 'saved', title: 'Saved', headline: 'R100.00', body: 'Put away this month.', image: 'saved' },
];

function headline(): string {
  return screen.getByTestId('carousel-headline').textContent?.trim() ?? '';
}

function stubReducedMotion(matches: boolean) {
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: matches && query === '(prefers-reduced-motion: reduce)',
    media: query,
    onchange: null,
    addEventListener: () => {},
    removeEventListener: () => {},
    addListener: () => {},
    removeListener: () => {},
    dispatchEvent: () => false,
  }));
}

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('Carousel', () => {
  it('exposes whether it is paused', async () => {
    render(Carousel, { slides });
    const carousel = screen.getByTestId('carousel');
    expect(carousel.getAttribute('data-paused')).toBe('false');
    await fireEvent.mouseEnter(carousel);
    expect(carousel.getAttribute('data-paused')).toBe('true');
    await fireEvent.mouseLeave(carousel);
    expect(carousel.getAttribute('data-paused')).toBe('false');
  });

  it('advances at the exported interval', () => {
    expect(CAROUSEL_INTERVAL_MS).toBe(6000);
  });

  it('advances every six seconds', async () => {
    vi.useFakeTimers();
    render(Carousel, { slides });

    expect(headline()).toBe('R150.00');
    await vi.advanceTimersByTimeAsync(5999);
    expect(headline()).toBe('R150.00');
    await vi.advanceTimersByTimeAsync(1);
    expect(headline()).toBe('R50.00');
    await vi.advanceTimersByTimeAsync(6000);
    expect(headline()).toBe('R100.00');
    await vi.advanceTimersByTimeAsync(6000);
    expect(headline()).toBe('R150.00');
  });

  it('pauses while the pointer is over it and starts again when it leaves', async () => {
    vi.useFakeTimers();
    render(Carousel, { slides });
    const carousel = screen.getByTestId('carousel');

    await fireEvent.mouseEnter(carousel);
    await vi.advanceTimersByTimeAsync(18_000);
    expect(headline()).toBe('R150.00');

    await fireEvent.mouseLeave(carousel);
    await vi.advanceTimersByTimeAsync(6000);
    expect(headline()).toBe('R50.00');
  });

  it('stays still when the system asks for reduced motion', async () => {
    stubReducedMotion(true);
    vi.useFakeTimers();
    render(Carousel, { slides });

    await vi.advanceTimersByTimeAsync(30_000);
    expect(headline()).toBe('R150.00');
  });

  it('changes the slide with the dots and the arrows', async () => {
    render(Carousel, { slides });

    await fireEvent.click(screen.getByTestId('carousel-next'));
    expect(headline()).toBe('R50.00');
    await fireEvent.click(screen.getByTestId('carousel-previous'));
    expect(headline()).toBe('R150.00');
    await fireEvent.click(screen.getAllByTestId('carousel-dot')[2]);
    expect(headline()).toBe('R100.00');
  });
});

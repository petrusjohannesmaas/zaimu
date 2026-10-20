import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/svelte';
import type { TithingSummary } from '$lib/api';
import TithingBlock from './TithingBlock.svelte';

function summary(overrides: Partial<TithingSummary> = {}): TithingSummary {
  return {
    categoryName: 'Tithing',
    incomeCents: 1_000_000,
    tithedCents: 80_000,
    percentTenths: 80,
    remainingCents: 20_000,
    reached: false,
    ...overrides,
  };
}

describe('TithingBlock', () => {
  it('shows the share, the income and what is left to reach the target', () => {
    render(TithingBlock, { summary: summary() });

    expect(screen.getByTestId('tithing-percent').textContent).toBe('8.0%');
    expect(screen.getByTestId('tithing-income').textContent).toBe('R10,000.00');
    expect(screen.getByTestId('tithing-remaining').textContent).toContain('R200.00 to reach 10%');
  });

  it('says the target is reached once the share passes 10%', () => {
    render(TithingBlock, { summary: summary({ tithedCents: 100_000, percentTenths: 100, remainingCents: 0, reached: true }) });
    expect(screen.getByTestId('tithing-percent').textContent).toBe('10.0%');
    expect(screen.getByTestId('tithing-remaining').textContent).toBe('Target reached');
  });

  it('says there is no income yet', () => {
    render(TithingBlock, {
      summary: summary({ incomeCents: 0, tithedCents: 0, percentTenths: 0, remainingCents: 0, reached: false }),
    });
    expect(screen.getByTestId('tithing-no-income').textContent).toBe('No income logged yet');
    expect(screen.queryByTestId('tithing-percent')).toBeNull();
  });

  it("shows the category's current name", () => {
    render(TithingBlock, { summary: summary({ categoryName: 'Church' }) });
    expect(screen.getByRole('heading', { name: 'Church' })).toBeTruthy();
  });
});

import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/svelte';
import { mockIPC } from '@tauri-apps/api/mocks';
import type { Category, Pots, RebalancePreview } from '$lib/api';
import Savings from './Savings.svelte';

const categories: Category[] = [
  {
    id: 13,
    name: 'Repairs',
    kind: 'spending',
    defaultEnvelope: 'surprise',
    icon: 'wrench',
    position: 13,
    archived: false,
    isTithing: false,
    entryCount: 0,
  },
];

const preview: RebalancePreview = {
  before: { generalCents: 0, wishFundCents: 30_000 },
  after: { generalCents: 18_000, wishFundCents: 12_000 },
  wishes: [{ id: 1, title: 'Bicycle', beforeCents: 20_000, afterCents: 12_000 }],
};

function backend(pots: Pots, onRebalance: () => void = () => {}) {
  mockIPC((command) => {
    if (command === 'savings_summary') return pots;
    if (command === 'list_categories') return categories;
    if (command === 'rebalance_preview') return preview;
    if (command === 'rebalance') {
      onRebalance();
      return { preview, readyWishes: [], lostWishes: [] };
    }
    if (command === 'plugin:store|load') return 1;
    if (command === 'plugin:store|get') return [null, false];
    if (command === 'plugin:store|set' || command === 'plugin:store|save') return null;
    return undefined;
  });
}

describe('Savings settings', () => {
  it('shows its own Savings heading', async () => {
    backend({ generalCents: 60_000, wishFundCents: 40_000 });
    render(Savings);

    expect(screen.getByRole('heading', { level: 1, name: 'Savings' })).toBeTruthy();
  });

  it('shows both pots and disables the actions at zero', async () => {
    backend({ generalCents: 0, wishFundCents: 0 });
    render(Savings);

    await waitFor(() => expect(screen.getByTestId('zero-savings-message').textContent).toContain('No savings to draw on'));
    expect(screen.getByTestId('burn-savings-button').hasAttribute('disabled')).toBe(true);
    expect(screen.getByTestId('rebalance-button').hasAttribute('disabled')).toBe(true);
  });

  it('opens the burn overlay with a message and the pots', async () => {
    backend({ generalCents: 60_000, wishFundCents: 40_000 });
    render(Savings);

    await waitFor(() => expect(screen.getByTestId('savings-general').textContent).toBe('R600.00'));
    await fireEvent.click(screen.getByTestId('burn-savings-button'));

    expect(await screen.findByTestId('overlay')).toBeTruthy();
    expect(screen.getByTestId('burn-overlay-message').textContent!.length).toBeGreaterThan(10);
  });

  it('shows the rebalance before and after and confirms it', async () => {
    let confirmed = 0;
    backend({ generalCents: 0, wishFundCents: 30_000 }, () => (confirmed += 1));
    render(Savings);

    await waitFor(() => expect(screen.getByTestId('rebalance-button').hasAttribute('disabled')).toBe(false));
    await fireEvent.click(screen.getByTestId('rebalance-button'));

    expect((await screen.findByTestId('rebalance-after')).textContent).toContain('R180.00');
    expect(screen.getByTestId('rebalance-wish').textContent).toContain('Bicycle');
    await fireEvent.click(screen.getByTestId('rebalance-confirm'));

    await waitFor(() => expect(confirmed).toBe(1));
  });
});

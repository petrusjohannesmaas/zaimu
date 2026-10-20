import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/svelte';
import { mockIPC } from '@tauri-apps/api/mocks';
import type { Pots, Wish } from '$lib/api';
import Wishlist from './Wishlist.svelte';

function wish(overrides: Partial<Wish>): Wish {
  return {
    id: 1,
    title: 'Bicycle',
    priceCents: 30_000,
    url: '',
    note: '',
    position: 1,
    createdOn: '2026-10-18',
    image: null,
    allocatedCents: 0,
    daysOnList: 3,
    ...overrides,
  };
}

function backend(wishes: Wish[], pots: Pots, onDelete: (id: number) => void = () => {}) {
  mockIPC((command, payload) => {
    if (command === 'list_wishes') return wishes;
    if (command === 'savings_summary') return pots;
    if (command === 'list_bought_wishes') return [];
    if (command === 'ready_wishes') return [];
    if (command === 'delete_wish') {
      onDelete(Number((payload as { id: number }).id));
      return null;
    }
    if (command === 'plugin:store|load') return 1;
    if (command === 'plugin:store|get') return [null, false];
    if (command === 'plugin:store|set' || command === 'plugin:store|save') return null;
    return undefined;
  });
}

const pots: Pots = { generalCents: 60_000, wishFundCents: 40_000 };

describe('Wishlist page', () => {
  it('shows the wish fund and each wish in funding order', async () => {
    backend(
      [
        wish({ id: 1, title: 'Bicycle', allocatedCents: 30_000 }),
        wish({ id: 2, title: 'Camera', priceCents: 20_000, position: 2, allocatedCents: 10_000, daysOnList: 2 }),
      ],
      pots,
    );
    render(Wishlist);

    await waitFor(() => expect(screen.getByTestId('wishlist-fund').textContent).toBe('R400.00'));
    const cards = screen.getAllByTestId('wish-card');
    expect(cards.map((card) => card.getAttribute('data-wish-id'))).toEqual(['1', '2']);
    expect(cards[0].textContent).toContain('Bicycle');
    expect(cards[0].textContent).toContain('On the list 3 days');
    expect(screen.getAllByTestId('wish-allocated')[0].textContent).toBe('R300.00');
    expect(screen.getAllByTestId('wish-allocated')[1].textContent).toBe('R100.00');
  });

  it('disables Add wish at three and says why', async () => {
    backend(
      [
        wish({ id: 1 }),
        wish({ id: 2, title: 'Camera', position: 2 }),
        wish({ id: 3, title: 'Desk', position: 3 }),
      ],
      pots,
    );
    render(Wishlist);

    await waitFor(() => expect(screen.getAllByTestId('wish-card')).toHaveLength(3));
    expect(screen.getByTestId('add-wish').hasAttribute('disabled')).toBe(true);
    expect(screen.getByTestId('wish-limit').textContent).toContain('Buy or remove a wish to add another');
  });

  it('asks before deleting a wish', async () => {
    let deleted = 0;
    backend([wish({ id: 7 })], pots, () => (deleted += 1));
    render(Wishlist);

    await waitFor(() => expect(screen.getByTestId('wish-card')).toBeTruthy());
    await fireEvent.click(screen.getByTestId('wish-delete'));
    expect(await screen.findByTestId('confirm-dialog')).toBeTruthy();
    await fireEvent.click(screen.getByTestId('confirm-accept'));

    await waitFor(() => expect(deleted).toBe(1));
  });
});

import { describe, expect, it } from 'vitest';
import { render, screen, waitFor } from '@testing-library/svelte';
import { mockIPC } from '@tauri-apps/api/mocks';
import type { Wish } from '$lib/api';
import BuyWishForm from './BuyWishForm.svelte';

const wish: Wish = {
  id: 1,
  title: 'Bicycle',
  priceCents: 30_000,
  url: '',
  note: '',
  position: 1,
  createdOn: '2026-10-18',
  image: null,
  allocatedCents: 10_000,
  daysOnList: 3,
};

describe('BuyWishForm', () => {
  it('does not offer the Saving envelope and starts on Want', async () => {
    mockIPC((command) => (command === 'list_categories' ? [] : undefined));
    render(BuyWishForm, { open: true, wish, onsaved: () => {} });

    const select = (await screen.findByTestId('buy-envelope')) as HTMLSelectElement;
    expect([...select.options].map((option) => option.value)).toEqual(['need', 'want', 'surprise']);
    await waitFor(() => expect(select.value).toBe('want'));
  });
});

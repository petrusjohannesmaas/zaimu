import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/svelte';
import type { Category, Pots } from '$lib/api';
import { fakeStore } from '../../test/fake-store';
import BurnForm from './BurnForm.svelte';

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

const pots: Pots = { generalCents: 60_000, wishFundCents: 40_000 };

function backend(saved: Record<string, unknown> = {}, list: Category[] = categories) {
  const calls: { command: string; args: unknown }[] = [];
  const store = fakeStore(saved, (command, args) => {
    calls.push({ command, args });
    if (command === 'list_categories') return list;
    if (command === 'add_burn') {
      return {
        entryId: 9,
        fromGeneralCents: 50_000,
        fromWishFundCents: 0,
        readyWishes: [],
        lostWishes: [{ id: 1, title: 'Bicycle' }],
      };
    }
    return undefined;
  });
  return { calls, store };
}

describe('BurnForm', () => {
  it('shows what comes from each pot and refuses more than both', async () => {
    backend();
    render(BurnForm, { open: true, pots, onsaved: () => {} });

    const amount = await screen.findByTestId('burn-amount');
    await fireEvent.input(amount, { target: { value: '700' } });
    await waitFor(() =>
      expect(screen.getByTestId('burn-preview').textContent).toContain('From general savings R600.00 · from the wish fund R100.00'),
    );

    await fireEvent.input(amount, { target: { value: '1,100' } });
    await fireEvent.click(screen.getByTestId('burn-save'));
    expect((await screen.findByTestId('burn-error')).textContent).toContain('both savings pots');
  });

  it('saves a burn and hands back the wishes that lost progress', async () => {
    const { calls } = backend();
    const onsaved = vi.fn();
    render(BurnForm, { open: true, pots, onsaved });

    const amount = await screen.findByTestId('burn-amount');
    await fireEvent.input(amount, { target: { value: '500' } });
    await fireEvent.click(screen.getByTestId('burn-save'));

    await waitFor(() => expect(onsaved).toHaveBeenCalled());
    expect(onsaved.mock.calls[0][0].lostWishes[0].title).toBe('Bicycle');
    const burn = calls.find((call) => call.command === 'add_burn');
    expect(burn?.args).toMatchObject({ input: { amountCents: 50_000, envelope: 'surprise', categoryId: 13 } });
  });

  it('does not offer the Saving envelope', async () => {
    backend();
    render(BurnForm, { open: true, pots, onsaved: () => {} });

    const select = (await screen.findByTestId('burn-envelope')) as HTMLSelectElement;
    expect([...select.options].map((option) => option.value)).toEqual(['need', 'want', 'surprise']);
  });

  it('falls back to Surprise when the category defaults to Saving', async () => {
    backend({}, [{ ...categories[0], defaultEnvelope: 'saving' }]);
    render(BurnForm, { open: true, pots, onsaved: () => {} });

    const select = (await screen.findByTestId('burn-envelope')) as HTMLSelectElement;
    await waitFor(() => expect(select.value).toBe('surprise'));
  });

  it('says the last-used category was not remembered when saving the setting fails', async () => {
    const { calls, store } = backend();
    store.failing.save = true;
    const onsaved = vi.fn();
    render(BurnForm, { open: true, pots, onsaved });

    await fireEvent.input(await screen.findByTestId('burn-amount'), { target: { value: '500' } });
    await fireEvent.click(screen.getByTestId('burn-save'));

    const message = (await screen.findByTestId('burn-error')).textContent ?? '';
    expect(message).toContain('The burn was saved');
    expect(message).toContain('last-used category');
    expect(message).toContain('The disk is full');
    expect(onsaved).toHaveBeenCalledTimes(1);

    await fireEvent.click(screen.getByTestId('burn-save'));
    expect(calls.filter((call) => call.command === 'add_burn')).toHaveLength(1);
  });
});

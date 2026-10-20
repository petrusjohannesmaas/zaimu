import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/svelte';
import type { Category, Pots } from '$lib/api';
import { fakeStore } from '../../test/fake-store';
import { settings } from '$lib/settings.svelte';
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

  it('keeps the form open with its message after a failed settings save, then closes on the next press', async () => {
    const { calls, store } = backend();
    store.failing.save = true;
    // Savings removes the form as soon as it hears about the burn.
    const onsaved = vi.fn(() => view.unmount());
    const view = render(BurnForm, { open: true, pots, onsaved });

    const amount = await screen.findByTestId('burn-amount');
    await fireEvent.input(amount, { target: { value: '500' } });
    await fireEvent.click(screen.getByTestId('burn-save'));

    const message = (await screen.findByTestId('burn-error')).textContent ?? '';
    expect(message).toContain('The burn was saved');
    expect(message).toContain('last-used category');
    expect(message).toContain('The disk is full');
    expect(message).toContain('Press Close.');
    expect(onsaved).not.toHaveBeenCalled();
    expect((amount as HTMLInputElement).disabled).toBe(true);
    expect((screen.getByTestId('burn-note') as HTMLTextAreaElement).disabled).toBe(true);
    expect(screen.getByTestId('burn-save').textContent).toContain('Close');

    await fireEvent.click(screen.getByTestId('burn-save'));
    expect(calls.filter((call) => call.command === 'add_burn')).toHaveLength(1);
    expect(onsaved).toHaveBeenCalledTimes(1);
    expect(onsaved.mock.calls[0][0].lostWishes[0].title).toBe('Bicycle');
  });

  async function fillAndSave(onsaved: () => void) {
    render(BurnForm, { open: true, pots, onsaved });
    const amount = await screen.findByTestId('burn-amount');
    await fireEvent.input(amount, { target: { value: '500' } });
    await fireEvent.click(screen.getByTestId('burn-save'));
  }

  it('tells the page once when Esc closes the form after a failed settings save', async () => {
    const { store } = backend();
    store.failing.save = true;
    const onsaved = vi.fn();
    await fillAndSave(onsaved);
    await screen.findByTestId('burn-error');
    expect(onsaved).not.toHaveBeenCalled();

    await fireEvent.keyDown(screen.getByTestId('burn-form'), { key: 'Escape' });
    await waitFor(() => expect(onsaved).toHaveBeenCalledTimes(1));
    expect(onsaved.mock.calls[0][0].lostWishes[0].title).toBe('Bicycle');
  });

  it('tells the page once when the form closes while the settings save is pending, then fails', async () => {
    const { store } = backend();
    let fail!: () => void;
    store.failing.save = true;
    store.gate.hold = new Promise<void>((resolve) => (fail = resolve));
    const onsaved = vi.fn();
    await fillAndSave(onsaved);
    await waitFor(() => expect(screen.getByTestId('burn-save').hasAttribute('disabled')).toBe(true));
    expect(onsaved).not.toHaveBeenCalled();

    await fireEvent.keyDown(screen.getByTestId('burn-form'), { key: 'Escape' });
    await waitFor(() => expect(onsaved).toHaveBeenCalledTimes(1));

    fail();
    await waitFor(() => expect(settings.saveError).toContain('The disk is full'));
    expect(onsaved).toHaveBeenCalledTimes(1);
  });

  it('tells the page once when the form closes while the settings save is pending, then succeeds', async () => {
    const { store } = backend();
    let release!: () => void;
    store.gate.hold = new Promise<void>((resolve) => (release = resolve));
    const onsaved = vi.fn();
    await fillAndSave(onsaved);
    await waitFor(() => expect(screen.getByTestId('burn-save').hasAttribute('disabled')).toBe(true));

    await fireEvent.keyDown(screen.getByTestId('burn-form'), { key: 'Escape' });
    await waitFor(() => expect(onsaved).toHaveBeenCalledTimes(1));

    release();
    await waitFor(() => expect(store.saves.length).toBeGreaterThan(0));
    expect(onsaved).toHaveBeenCalledTimes(1);
  });
});

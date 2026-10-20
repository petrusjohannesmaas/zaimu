import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/svelte';
import type { Category } from '$lib/api';
import { settings } from '$lib/settings.svelte';
import { fakeStore } from '../test/fake-store';
import EntryForm from './EntryForm.svelte';

const categories: Category[] = [
  {
    id: 1,
    name: 'Groceries',
    kind: 'spending',
    defaultEnvelope: 'need',
    icon: 'shopping-cart',
    position: 1,
    archived: false,
    isTithing: false,
    entryCount: 0,
  },
  {
    id: 6,
    name: 'Snacks',
    kind: 'spending',
    defaultEnvelope: 'want',
    icon: 'cookie',
    position: 6,
    archived: false,
    isTithing: false,
    entryCount: 0,
  },
  {
    id: 16,
    name: 'Salary',
    kind: 'income',
    defaultEnvelope: null,
    icon: 'banknote',
    position: 1,
    archived: false,
    isTithing: false,
    entryCount: 0,
  },
  {
    id: 17,
    name: 'Old job',
    kind: 'income',
    defaultEnvelope: null,
    icon: 'briefcase',
    position: 2,
    archived: true,
    isTithing: false,
    entryCount: 0,
  },
];

function backend(saved: Record<string, unknown> = {}) {
  return fakeStore(saved, (cmd) => (cmd === 'list_categories' ? categories : undefined));
}

describe('EntryForm', () => {
  it('takes the last-used category and its envelope, and counts the note', async () => {
    backend({ lastCategoryId: 6 });
    await settings.load();
    render(EntryForm, { open: true });

    const categorySelect = (await screen.findByTestId('entry-category')) as HTMLSelectElement;
    await waitFor(() => expect(categorySelect.value).toBe('6'));
    const envelope = screen.getByTestId('entry-envelope') as HTMLSelectElement;
    expect(envelope.value).toBe('want');

    await fireEvent.input(screen.getByTestId('entry-note'), { target: { value: 'Coffee' } });
    expect(screen.getByTestId('entry-note-counter').textContent).toBe('6/280');

    // Another category takes its default envelope, which the user can change.
    await fireEvent.change(categorySelect, { target: { value: '1' } });
    expect(envelope.value).toBe('need');
    await fireEvent.change(envelope, { target: { value: 'saving' } });
    expect(envelope.value).toBe('saving');
  });

  it('offers income categories and no envelope for a received entry', async () => {
    backend();
    await settings.load();
    render(EntryForm, { open: true });

    await screen.findByTestId('entry-category');
    await fireEvent.click(screen.getByTestId('entry-kind-received'));
    expect(screen.getByTestId('entry-kind-received').getAttribute('aria-pressed')).toBe('true');

    await waitFor(() => expect(screen.queryByTestId('entry-envelope')).toBeNull());
    const categorySelect = screen.getByTestId('entry-category') as HTMLSelectElement;
    expect([...categorySelect.options].map((option) => option.textContent)).toEqual(['Salary']);
  });

  it('refuses a zero amount and a date after today', async () => {
    backend();
    await settings.load();
    render(EntryForm, { open: true });

    const amount = (await screen.findByTestId('entry-amount')) as HTMLInputElement;
    await fireEvent.input(amount, { target: { value: '0' } });
    expect(amount.value).toBe('0');
    await fireEvent.click(screen.getByTestId('entry-save'));
    expect((await screen.findByTestId('entry-error')).textContent).toContain('above R0');

    await fireEvent.input(amount, { target: { value: '10' } });
    await fireEvent.input(screen.getByTestId('entry-date'), { target: { value: '2099-01-01' } });
    await fireEvent.click(screen.getByTestId('entry-save'));
    expect((await screen.findByTestId('entry-error')).textContent).toContain('after today');
  });

  it('says the last-used category was not remembered when saving the setting fails, and does not store the entry twice', async () => {
    const calls: string[] = [];
    const store = fakeStore({}, (cmd) => {
      calls.push(cmd);
      return cmd === 'list_categories' ? categories : undefined;
    });
    await settings.load();
    store.failing.save = true;
    render(EntryForm, { open: true });

    await fireEvent.input(await screen.findByTestId('entry-amount'), { target: { value: '25' } });
    await fireEvent.click(screen.getByTestId('entry-save'));

    const message = (await screen.findByTestId('entry-error')).textContent ?? '';
    expect(message).toContain('The entry was saved');
    expect(message).toContain('last-used category');
    expect(message).toContain('The disk is full');
    expect(message).toContain('Press Close to close');
    expect((screen.getByTestId('entry-amount') as HTMLInputElement).disabled).toBe(true);
    expect(screen.getByTestId('entry-save').textContent).toContain('Close');
    expect(calls.filter((cmd) => cmd === 'add_entry')).toHaveLength(1);

    // A second press only closes the form.
    await fireEvent.click(screen.getByTestId('entry-save'));
    expect(calls.filter((cmd) => cmd === 'add_entry')).toHaveLength(1);
    await waitFor(() => expect(screen.queryByTestId('entry-form')).toBeNull());
  });
});

import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/svelte';
import { settings } from '$lib/settings.svelte';
import { fakeStore } from '../../test/fake-store';
import Appearance from './Appearance.svelte';

describe('Appearance', () => {
  it('shows a message when the settings cannot be saved', async () => {
    const store = fakeStore();
    await settings.load();
    store.failing.save = true;

    render(Appearance);
    await fireEvent.click(screen.getByRole('button', { name: 'Dark' }));

    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toContain('Could not save your settings');
  });
});

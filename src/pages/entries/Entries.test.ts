import { describe, expect, it } from 'vitest';
import { render, screen, waitFor } from '@testing-library/svelte';
import { mockIPC } from '@tauri-apps/api/mocks';
import Entries from './Entries.svelte';

describe('Entries page', () => {
  it('shows the error when the categories cannot be loaded', async () => {
    mockIPC((command) => {
      if (command === 'list_entries') return [];
      if (command === 'list_categories') throw new Error('The categories could not be read');
      return undefined;
    });
    render(Entries);

    await waitFor(() =>
      expect(screen.getByTestId('entries-error').textContent).toContain('The categories could not be read'),
    );
  });
});

import { fireEvent, render, screen } from '@testing-library/svelte';
import { mockIPC } from '@tauri-apps/api/mocks';
import { describe, expect, it } from 'vitest';
import App from './App.svelte';

describe('App', () => {
  it('opens the main area with no sign-in screen', () => {
    render(App);
    expect(screen.getByTestId('app-shell')).toBeTruthy();
    expect(screen.queryByText(/sign in/i)).toBeNull();
    expect(screen.queryByLabelText(/password/i)).toBeNull();
  });

  it("Home's Add entry opens the entry form", async () => {
    mockIPC((command) => {
      if (command === 'list_entries' || command === 'list_wishes' || command === 'list_categories' || command === 'ready_wishes') return [];
      if (command === 'savings_summary') return { generalCents: 0, wishFundCents: 0 };
      return undefined;
    });
    render(App);
    expect(screen.queryByTestId('entry-form')).toBeNull();
    await fireEvent.click(await screen.findByTestId('overview-add-entry'));
    expect(await screen.findByTestId('entry-form')).toBeTruthy();
  });
});

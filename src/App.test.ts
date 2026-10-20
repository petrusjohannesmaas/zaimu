import { render, screen } from '@testing-library/svelte';
import { describe, expect, it } from 'vitest';
import App from './App.svelte';

describe('App', () => {
  it('opens the main area with no sign-in screen', () => {
    render(App);
    expect(screen.getByTestId('app-shell')).toBeTruthy();
    expect(screen.queryByText(/sign in/i)).toBeNull();
    expect(screen.queryByLabelText(/password/i)).toBeNull();
  });
});

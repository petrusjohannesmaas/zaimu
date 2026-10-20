import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/svelte';
import { mockIPC } from '@tauri-apps/api/mocks';
import ReflectionCard from './ReflectionCard.svelte';

function backend(stored: Record<string, string> = {}) {
  const calls = { gets: 0, saves: [] as { month: string; text: string }[] };
  mockIPC((command, args) => {
    if (command === 'get_reflection') {
      calls.gets += 1;
      const month = String(args?.month);
      return stored[month] ? { month, text: stored[month] } : null;
    }
    if (command === 'save_reflection') {
      const month = String(args?.month);
      const text = String(args?.text);
      calls.saves.push({ month, text });
      if (text.trim()) stored[month] = text.trim();
      else delete stored[month];
      return undefined;
    }
    return undefined;
  });
  return calls;
}

describe('ReflectionCard', () => {
  it('asks about last month in the first week and hides once it is written', async () => {
    const calls = backend();
    render(ReflectionCard, { month: '2026-10', currentDay: '2026-10-03' });

    await screen.findByTestId('reflection-card');
    expect(screen.getByTestId('reflection-heading').textContent?.trim()).toBe('How did September 2026 go?');

    await fireEvent.click(screen.getByTestId('reflection-open'));
    const input = await screen.findByTestId('reflection-input');
    expect(input.getAttribute('placeholder')).toContain('What did I save?');
    await fireEvent.input(input, { target: { value: 'I saved more and cooked at home.' } });
    await fireEvent.click(screen.getByTestId('reflection-save'));

    await waitFor(() => expect(calls.saves).toEqual([{ month: '2026-09', text: 'I saved more and cooked at home.' }]));
    await waitFor(() => expect(screen.queryByTestId('reflection-card')).toBeNull());
  });

  it('stays hidden after the seventh when last month has a reflection', async () => {
    const calls = backend({ '2026-09': 'September went well.' });
    render(ReflectionCard, { month: '2026-10', currentDay: '2026-10-03' });

    await waitFor(() => expect(calls.gets).toBe(1));
    expect(screen.queryByTestId('reflection-card')).toBeNull();
  });

  it('is gone after the seventh and back for the month it belongs to', async () => {
    const calls = backend();
    render(ReflectionCard, { month: '2026-10', currentDay: '2026-10-10' });

    await waitFor(() => expect(calls.gets).toBe(1));
    expect(screen.queryByTestId('reflection-card')).toBeNull();
  });

  it('reloads the text when an earlier month is opened', async () => {
    const calls = backend({ '2026-09': 'September text.' });
    const { rerender } = render(ReflectionCard, { month: '2026-10', currentDay: '2026-10-10' });

    await waitFor(() => expect(calls.gets).toBe(1));
    expect(screen.queryByTestId('reflection-card')).toBeNull();

    await rerender({ month: '2026-09', currentDay: '2026-10-10' });
    await screen.findByTestId('reflection-card-text');
    expect(screen.getByTestId('reflection-card-text').textContent?.trim()).toBe('September text.');
  });

  it('shows and edits a past month reflection', async () => {
    const calls = backend({ '2026-09': 'First thought.' });
    render(ReflectionCard, { month: '2026-09', currentDay: '2026-10-10' });

    await screen.findByTestId('reflection-card');
    expect(screen.getByTestId('reflection-card-text').textContent?.trim()).toBe('First thought.');

    await fireEvent.click(screen.getByTestId('reflection-open'));
    const input = (await screen.findByTestId('reflection-input')) as HTMLTextAreaElement;
    expect(input.value).toBe('First thought.');
    await fireEvent.input(input, { target: { value: 'Second thought.' } });
    await fireEvent.click(screen.getByTestId('reflection-save'));

    await waitFor(() => expect(calls.saves).toEqual([{ month: '2026-09', text: 'Second thought.' }]));
    await waitFor(() => expect(screen.getByTestId('reflection-card-text').textContent?.trim()).toBe('Second thought.'));
  });
});

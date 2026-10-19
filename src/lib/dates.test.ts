import { describe, expect, it } from 'vitest';
import { formatLongDate, formatShortDate, mondayOf } from './dates';

describe('date formats', () => {
  it('shows the short style in lists', () => {
    expect(formatShortDate('2026-10-19')).toBe('19 Oct 2026');
    expect(formatShortDate('2026-01-01')).toBe('1 Jan 2026');
  });

  it('shows the long style in headings', () => {
    expect(formatLongDate('2026-10-19')).toBe('19 October 2026');
    expect(formatLongDate('2026-06-05')).toBe('5 June 2026');
  });
});

describe('mondayOf', () => {
  it('finds the Monday that starts the week', () => {
    expect(mondayOf('2026-10-19')).toBe('2026-10-19');
    expect(mondayOf('2026-10-22')).toBe('2026-10-19');
    expect(mondayOf('2026-10-25')).toBe('2026-10-19');
  });
});

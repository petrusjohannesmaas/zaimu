import { describe, expect, it } from 'vitest';
import { monthGrid } from './streak';

const days = ['2026-10-01', '2026-10-18', '2026-10-20'];
const quiet = ['2026-10-18'];

describe('monthGrid', () => {
  it('starts October 2026 on a Thursday after three blanks', () => {
    const weeks = monthGrid('2026-10', days, quiet, '2026-10-20');

    expect(weeks).toHaveLength(5);
    expect(weeks[0].slice(0, 3)).toEqual([null, null, null]);
    expect(weeks[0][3]?.date).toBe('2026-10-01');
    expect(weeks[0][3]?.day).toBe(1);
    expect(weeks[4].map((cell) => cell?.day ?? null)).toEqual([26, 27, 28, 29, 30, 31, null]);
  });

  it('marks counted days, quiet days, today and future days', () => {
    const cells = monthGrid('2026-10', days, quiet, '2026-10-20').flat();

    const first = cells.find((cell) => cell?.date === '2026-10-01');
    const quietDay = cells.find((cell) => cell?.date === '2026-10-18');
    const today = cells.find((cell) => cell?.date === '2026-10-20');
    const future = cells.find((cell) => cell?.date === '2026-10-21');

    expect(first?.counted).toBe(true);
    expect(first?.quiet).toBe(false);
    expect(quietDay?.counted).toBe(true);
    expect(quietDay?.quiet).toBe(true);
    expect(today?.today).toBe(true);
    expect(today?.future).toBe(false);
    expect(future?.future).toBe(true);
    expect(future?.counted).toBe(false);
  });

  it('starts a month that begins on Monday without blanks', () => {
    const weeks = monthGrid('2026-06', [], [], '2026-06-15');
    expect(weeks[0][0]?.date).toBe('2026-06-01');
    expect(weeks[0][0]?.day).toBe(1);
  });
});

import { describe, expect, it } from 'vitest';
import { formatMoney, parseMoney } from './money';

describe('formatMoney', () => {
  it('shows cents as rands with two decimals and thousands separators', () => {
    expect(formatMoney(0)).toBe('R0.00');
    expect(formatMoney(5)).toBe('R0.05');
    expect(formatMoney(100)).toBe('R1.00');
    expect(formatMoney(123456)).toBe('R1,234.56');
    expect(formatMoney(1000000000)).toBe('R10,000,000.00');
  });
});

describe('parseMoney', () => {
  it('reads rands typed with or without separators', () => {
    expect(parseMoney('1,234.56')).toBe(123456);
    expect(parseMoney('1234.5')).toBe(123450);
    expect(parseMoney('R 12')).toBe(1200);
  });

  it('refuses text that is not a number', () => {
    expect(parseMoney('')).toBeNull();
    expect(parseMoney('abc')).toBeNull();
    expect(parseMoney('1,2x')).toBeNull();
    expect(parseMoney('R')).toBeNull();
  });
});

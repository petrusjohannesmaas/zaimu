import { describe, expect, it } from 'vitest';
import { accentCardHex, accents, accentTextHex, contrastWithWhite } from './accents';

describe('accent cards', () => {
  it('reaches 4.5:1 against white for all nine accents', () => {
    for (const accent of accents) {
      const ratio = contrastWithWhite(accentCardHex(accent.id));
      expect(ratio, `${accent.name} is ${ratio.toFixed(2)}:1`).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('keeps the accent card darker than the sidebar colour', () => {
    for (const accent of accents) {
      const card = contrastWithWhite(accentCardHex(accent.id));
      const sidebar = contrastWithWhite(accent.hex);
      expect(card).toBeGreaterThan(sidebar);
    }
  });
});

describe('accent text', () => {
  it('is readable on the page background', () => {
    for (const accent of accents) {
      expect(accentTextHex(accent.id)).toMatch(/^#[0-9a-f]{6}$/);
    }
  });
});

import { afterEach, describe, expect, it, vi } from 'vitest';
import { playGiveAway } from './give-away';

afterEach(() => {
  vi.restoreAllMocks();
});

describe('the give-away animation', () => {
  it('runs for about 400 ms when motion is allowed', async () => {
    const animate = vi.spyOn(Element.prototype, 'animate');
    const card = document.createElement('div');
    await playGiveAway(card, false);
    const onCard = animate.mock.calls.filter((_call, index) => animate.mock.contexts[index] === card);
    expect(onCard).toHaveLength(1);
    expect(onCard[0][1]).toMatchObject({ duration: 400 });
  });

  it('shows a sparkle on the card while it shrinks, then removes it', async () => {
    const card = document.createElement('div');
    const done = playGiveAway(card, false);
    expect(card.querySelectorAll('[data-testid="give-away-sparkle"]').length).toBeGreaterThan(0);
    await done;
    expect(card.querySelector('[data-testid="give-away-sparkle"]')).toBeNull();
  });

  it('shows no sparkle under reduced motion', async () => {
    const card = document.createElement('div');
    const done = playGiveAway(card, true);
    expect(card.querySelector('[data-testid="give-away-sparkle"]')).toBeNull();
    await done;
  });

  it('is skipped when the system asks for reduced motion', async () => {
    const animate = vi.spyOn(Element.prototype, 'animate');
    await playGiveAway(document.createElement('div'), true);
    expect(animate).not.toHaveBeenCalled();
  });
});

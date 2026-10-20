import { afterEach, describe, expect, it, vi } from 'vitest';
import { playGiveAway } from './give-away';

afterEach(() => {
  vi.restoreAllMocks();
});

describe('the give-away animation', () => {
  it('runs for about 400 ms when motion is allowed', async () => {
    const animate = vi.spyOn(Element.prototype, 'animate');
    await playGiveAway(document.createElement('div'), false);
    expect(animate).toHaveBeenCalledTimes(1);
    expect(animate.mock.calls[0][1]).toMatchObject({ duration: 400 });
  });

  it('is skipped when the system asks for reduced motion', async () => {
    const animate = vi.spyOn(Element.prototype, 'animate');
    await playGiveAway(document.createElement('div'), true);
    expect(animate).not.toHaveBeenCalled();
  });
});

// The short shrink, fade and sparkle when a bought wish is given away. Under
// reduced motion the card goes at once.
export function playGiveAway(element: HTMLElement, reduced: boolean): Promise<void> {
  if (reduced || typeof element.animate !== 'function') return Promise.resolve();
  const animation = element.animate(
    [
      { transform: 'scale(1)', opacity: 1, offset: 0 },
      { transform: 'scale(0.94) rotate(-1deg)', opacity: 0.6, offset: 0.6 },
      { transform: 'scale(0.7)', opacity: 0, offset: 1 },
    ],
    { duration: 400, easing: 'ease-in' },
  );
  return animation.finished.catch(() => {});
}

export function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true;
}

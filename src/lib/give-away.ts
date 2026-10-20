// The short shrink, fade and sparkle when a bought wish is given away. Under
// reduced motion the card goes at once.
const DURATION = 400;
const SPARKLES = [
  { left: '15%', top: '20%', dx: -14, dy: -18 },
  { left: '82%', top: '25%', dx: 16, dy: -16 },
  { left: '30%', top: '75%', dx: -12, dy: 16 },
  { left: '72%', top: '70%', dx: 14, dy: 18 },
];

function addSparkles(element: HTMLElement): { remove: () => void; animations: Animation[] } {
  const stars: HTMLElement[] = SPARKLES.map((spot) => {
    const star = document.createElement('span');
    star.setAttribute('data-testid', 'give-away-sparkle');
    star.setAttribute('aria-hidden', 'true');
    star.textContent = '✦';
    star.style.cssText = `position:absolute;left:${spot.left};top:${spot.top};pointer-events:none;font-size:18px;line-height:1;color:#f5b301;`;
    element.appendChild(star);
    return star;
  });
  const animations = stars.map((star, index) =>
    star.animate(
      [
        { transform: 'translate(0, 0) scale(0.2)', opacity: 0, offset: 0 },
        { transform: `translate(${SPARKLES[index].dx / 2}px, ${SPARKLES[index].dy / 2}px) scale(1.2)`, opacity: 1, offset: 0.4 },
        { transform: `translate(${SPARKLES[index].dx}px, ${SPARKLES[index].dy}px) scale(0.4)`, opacity: 0, offset: 1 },
      ],
      { duration: DURATION, easing: 'ease-out' },
    ),
  );
  return { remove: () => stars.forEach((star) => star.remove()), animations };
}

export function playGiveAway(element: HTMLElement, reduced: boolean): Promise<void> {
  if (reduced || typeof element.animate !== 'function') return Promise.resolve();
  const sparkles = addSparkles(element);
  const animation = element.animate(
    [
      { transform: 'scale(1)', opacity: 1, offset: 0 },
      { transform: 'scale(0.94) rotate(-1deg)', opacity: 0.6, offset: 0.6 },
      { transform: 'scale(0.7)', opacity: 0, offset: 1 },
    ],
    { duration: DURATION, easing: 'ease-in' },
  );
  return Promise.all([animation.finished, ...sparkles.animations.map((a) => a.finished)])
    .catch(() => {})
    .then(() => sparkles.remove());
}

export function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true;
}

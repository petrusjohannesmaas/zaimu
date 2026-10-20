// Money crosses the backend boundary as integer cents and is shown as
// "R1,234.56". Parsing returns cents, or null when the text is not a number.

export function formatMoney(cents: number): string {
  const sign = cents < 0 ? '-' : '';
  const whole = Math.trunc(Math.abs(cents) / 100);
  const rest = Math.abs(cents) % 100;
  return `${sign}R${whole.toLocaleString('en-US')}.${String(rest).padStart(2, '0')}`;
}

export function parseMoney(text: string): number | null {
  const cleaned = text.trim().replace(/^R/i, '').replace(/,/g, '').trim();
  if (!/^-?\d+(\.\d+)?$/.test(cleaned)) return null;
  return Math.round(Number(cleaned) * 100);
}

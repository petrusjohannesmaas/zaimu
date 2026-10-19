// Dates cross the boundary as local ISO days, `YYYY-MM-DD`. Formatting and
// week maths use UTC so a day never moves across a time zone.

const SHORT_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const LONG_MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

export function parseDay(day: string): Date {
  const [year, month, date] = day.split('-').map(Number);
  if (!year || !month || !date) throw new Error(`${day} is not a date`);
  return new Date(Date.UTC(year, month - 1, date));
}

export function toDay(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export function today(): string {
  const now = new Date();
  return toDay(new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())));
}

export function formatShortDate(day: string): string {
  const date = parseDay(day);
  return `${date.getUTCDate()} ${SHORT_MONTHS[date.getUTCMonth()]} ${date.getUTCFullYear()}`;
}

export function formatLongDate(day: string): string {
  const date = parseDay(day);
  return `${date.getUTCDate()} ${LONG_MONTHS[date.getUTCMonth()]} ${date.getUTCFullYear()}`;
}

export function mondayOf(day: string): string {
  const date = parseDay(day);
  const offset = (date.getUTCDay() + 6) % 7;
  date.setUTCDate(date.getUTCDate() - offset);
  return toDay(date);
}

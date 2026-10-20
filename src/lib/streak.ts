// The month grid for the streak calendar: Monday-first weeks, with empty
// cells before the first day and after the last.

import { DAY_MS, mondayOf, parseDay, toDay } from './dates';

export type StreakDay = {
  date: string;
  day: number;
  counted: boolean;
  quiet: boolean;
  today: boolean;
  future: boolean;
};

export type StreakWeek = (StreakDay | null)[];

export function monthGrid(
  month: string,
  days: string[],
  quietDays: string[],
  todayDay: string,
): StreakWeek[] {
  const start = parseDay(`${month}-01`);
  const year = start.getUTCFullYear();
  const monthIndex = start.getUTCMonth();
  const dayCount = new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate();
  const counted = new Set(days);
  const quiet = new Set(quietDays);

  const blanks = Math.round((start.getTime() - parseDay(mondayOf(`${month}-01`)).getTime()) / DAY_MS);
  const cells: (StreakDay | null)[] = Array.from({ length: blanks }, () => null);
  for (let day = 1; day <= dayCount; day += 1) {
    const date = toDay(new Date(Date.UTC(year, monthIndex, day)));
    cells.push({
      date,
      day,
      counted: counted.has(date),
      quiet: quiet.has(date),
      today: date === todayDay,
      future: date > todayDay,
    });
  }
  while (cells.length % 7 !== 0) cells.push(null);

  const weeks: StreakWeek[] = [];
  for (let index = 0; index < cells.length; index += 7) {
    weeks.push(cells.slice(index, index + 7));
  }
  return weeks;
}

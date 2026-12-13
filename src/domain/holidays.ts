import { type Ymd, ymdKey } from "./dates";

export interface HolidayCalendar {
  readonly id: string;
  readonly description: string;
  isHoliday(ymd: Ymd): boolean;
}

/** Gregorian Easter Sunday (anonymous / Meeus algorithm). */
export function easterSunday(year: number): Ymd {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return { y: year, m: month, d: day };
}

function shift(ymd: Ymd, days: number): Ymd {
  const t = new Date(Date.UTC(ymd.y, ymd.m - 1, ymd.d + days));
  return { y: t.getUTCFullYear(), m: t.getUTCMonth() + 1, d: t.getUTCDate() };
}

const cache = new Map<number, ReadonlySet<string>>();

function euCommonHolidays(year: number): ReadonlySet<string> {
  let set = cache.get(year);
  if (!set) {
    const easter = easterSunday(year);
    set = new Set(
      [
        { y: year, m: 1, d: 1 }, // New Year's Day
        shift(easter, -2), // Good Friday
        shift(easter, 1), // Easter Monday
        { y: year, m: 5, d: 1 }, // Labour Day
        shift(easter, 39), // Ascension Day
        shift(easter, 50), // Whit Monday
        { y: year, m: 12, d: 25 }, // Christmas Day
        { y: year, m: 12, d: 26 }, // Second Christmas Day / St Stephen's Day
      ].map(ymdKey),
    );
    cache.set(year, set);
  }
  return set;
}

/**
 * Default calendar: public holidays observed in most EU Member States (see README, "Holiday calendar").
 * It deliberately errs towards the consumer (a longer window). Replace it per consumer country if needed.
 */
export const EU_COMMON_CALENDAR: HolidayCalendar = {
  id: "eu-common",
  description:
    "1 Jan, Good Friday, Easter Monday, 1 May, Ascension Day, Whit Monday, 25 Dec, 26 Dec",
  isHoliday: (ymd) => euCommonHolidays(ymd.y).has(ymdKey(ymd)),
};

/** Calendar with no holidays: only weekends roll over. Useful in tests. */
export const NO_HOLIDAYS: HolidayCalendar = {
  id: "none",
  description: "No public holidays",
  isHoliday: () => false,
};

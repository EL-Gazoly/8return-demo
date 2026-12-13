import type { Ymd } from "@/domain/dates";

/** A calendar date (no time zone) as text, e.g. "Monday 22 June 2026". */
export function formatYmd(ymd: Ymd, locale = "en-GB"): string {
  return new Intl.DateTimeFormat(locale, { dateStyle: "full", timeZone: "UTC" }).format(
    new Date(Date.UTC(ymd.y, ymd.m - 1, ymd.d)),
  );
}

/** Display helpers. Timestamps are stored in UTC and rendered in the viewer's locale and time zone. */

export function formatDateTime(
  value: Date | string,
  locale: string | undefined,
  timeZone: string | undefined,
): string {
  const d = typeof value === "string" ? new Date(value) : value;
  return new Intl.DateTimeFormat(locale, {
    dateStyle: "long",
    timeStyle: "long",
    timeZone,
  }).format(d);
}

export function formatDate(value: Date | string, locale: string | undefined, timeZone: string | undefined): string {
  const d = typeof value === "string" ? new Date(value) : value;
  return new Intl.DateTimeFormat(locale, { dateStyle: "long", timeZone }).format(d);
}

export function formatUtc(value: Date | string): string {
  const d = typeof value === "string" ? new Date(value) : value;
  return `${d.toISOString().slice(0, 16).replace("T", " ")} UTC`;
}

export function formatMoney(cents: number, currency: string, locale = "en"): string {
  return new Intl.NumberFormat(locale, { style: "currency", currency }).format(cents / 100);
}

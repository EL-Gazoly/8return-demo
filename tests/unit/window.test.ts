import { describe, expect, it } from "vitest";
import { ymdKey } from "@/domain/dates";
import { EU_COMMON_CALENDAR, NO_HOLIDAYS, easterSunday } from "@/domain/holidays";
import { computeWindow, isTimely, refundDeadline } from "@/domain/window";

const BRU = { timeZone: "Europe/Brussels" } as const;
const run = (...delivered: (string | null)[]) =>
  computeWindow(delivered.map((d) => (d ? new Date(d) : null)), BRU);

function endsOn(w: ReturnType<typeof computeWindow>): string {
  if (w.state !== "running") throw new Error("window not running");
  return ymdKey(w.endsOn);
}

describe("rule: the window ends 14 days after delivery of the LAST item", () => {
  it("is delivery day + 14 for a single item", () => {
    expect(endsOn(run("2026-06-01T08:00:00Z"))).toBe("2026-06-15"); // Monday -> Monday
  });

  it("uses the last delivered item of a multi-item order", () => {
    const w = run("2026-06-01T08:00:00Z", "2026-06-03T08:00:00Z", "2026-06-02T08:00:00Z");
    expect(endsOn(w)).toBe("2026-06-17");
  });

  it("counts the delivery day in the consumer's zone, not UTC", () => {
    // 22:30Z on 1 June is already 2 June in Brussels.
    expect(endsOn(run("2026-06-01T22:30:00Z"))).toBe("2026-06-16");
  });

  it("is open through the whole last day and over at local midnight (Brussels, summer)", () => {
    const w = run("2026-06-01T08:00:00Z");
    if (w.state !== "running") throw new Error("expected running");
    expect(w.expiresAt.toISOString()).toBe("2026-06-15T22:00:00.000Z");
  });

  it("is correct in winter time too", () => {
    const w = run("2026-12-02T10:00:00Z"); // Wed -> Wed 16 Dec
    if (w.state !== "running") throw new Error("expected running");
    expect(ymdKey(w.endsOn)).toBe("2026-12-16");
    expect(w.expiresAt.toISOString()).toBe("2026-12-16T23:00:00.000Z");
  });
});

describe("rule: a last day on a weekend or public holiday extends to the next working day", () => {
  it("rolls Saturday to Monday", () => {
    const w = run("2026-06-06T10:00:00Z"); // Sat 6 Jun -> raw Sat 20 Jun
    if (w.state !== "running") throw new Error("expected running");
    expect(ymdKey(w.rawEndsOn)).toBe("2026-06-20");
    expect(ymdKey(w.endsOn)).toBe("2026-06-22");
  });

  it("rolls Sunday to Monday", () => {
    expect(endsOn(run("2026-06-07T10:00:00Z"))).toBe("2026-06-22");
  });

  it("rolls a public holiday (Easter Monday) to Tuesday", () => {
    expect(endsOn(run("2026-03-23T10:00:00Z"))).toBe("2026-04-07"); // raw Mon 6 Apr = Easter Monday
  });

  it("rolls Good Friday through the weekend and Easter Monday to Tuesday", () => {
    expect(endsOn(run("2026-03-20T10:00:00Z"))).toBe("2026-04-07"); // raw Fri 3 Apr
  });

  it("rolls 1 May (Friday) over the weekend to Monday", () => {
    expect(endsOn(run("2026-04-17T10:00:00Z"))).toBe("2026-05-04");
  });

  it("rolls Christmas Friday over 26 Dec (Saturday) and Sunday", () => {
    expect(endsOn(run("2026-12-11T10:00:00Z"))).toBe("2026-12-28");
  });

  it("only rolls weekends when the calendar has no holidays", () => {
    const w = computeWindow([new Date("2026-03-23T10:00:00Z")], { ...BRU, calendar: NO_HOLIDAYS });
    expect(endsOn(w)).toBe("2026-04-06");
  });

  it("documents the default calendar", () => {
    expect(EU_COMMON_CALENDAR.description).toContain("Easter Monday");
    expect(easterSunday(2026)).toEqual({ y: 2026, m: 4, d: 5 });
    expect(easterSunday(2025)).toEqual({ y: 2025, m: 4, d: 20 });
    expect(easterSunday(2027)).toEqual({ y: 2027, m: 3, d: 28 });
    expect(EU_COMMON_CALENDAR.isHoliday({ y: 2026, m: 5, d: 14 })).toBe(true); // Ascension
    expect(EU_COMMON_CALENDAR.isHoliday({ y: 2026, m: 5, d: 25 })).toBe(true); // Whit Monday
    expect(EU_COMMON_CALENDAR.isHoliday({ y: 2026, m: 6, d: 15 })).toBe(false);
  });

  it("handles the DST change inside the extended period", () => {
    const w = run("2026-03-14T10:00:00Z"); // Sat -> raw Sat 28 Mar -> Mon 30 Mar
    if (w.state !== "running") throw new Error("expected running");
    expect(ymdKey(w.endsOn)).toBe("2026-03-30");
    expect(w.expiresAt.toISOString()).toBe("2026-03-30T22:00:00.000Z");
  });
});

describe("rule: withdrawal before delivery is allowed", () => {
  it("has not started when any item is undelivered, and any submission time is timely", () => {
    const w = run("2026-06-01T08:00:00Z", null);
    expect(w.state).toBe("not_started");
    expect(isTimely(w, new Date("2030-01-01T00:00:00Z"))).toBe(true);
  });

  it("has not started when nothing is delivered", () => {
    expect(run(null, null).state).toBe("not_started");
    expect(computeWindow([], BRU).state).toBe("not_started");
  });
});

describe("rule: timeliness is judged by submission time", () => {
  const w = run("2026-06-01T08:00:00Z"); // expires 2026-06-15T22:00:00Z

  it("accepts a statement submitted in the last second of the last day", () => {
    expect(isTimely(w, new Date("2026-06-15T21:59:59.999Z"))).toBe(true);
  });

  it("rejects one submitted at the first instant after the period", () => {
    expect(isTimely(w, new Date("2026-06-15T22:00:00.000Z"))).toBe(false);
  });

  it("does not depend on when the statement is later processed or acknowledged", () => {
    const submittedAt = new Date("2026-06-15T21:00:00Z");
    // Processing a week later must not change the verdict: only the submission time is passed in.
    expect(isTimely(w, submittedAt)).toBe(true);
  });
});

describe("refund deadline", () => {
  it("is 14 days after the withdrawal was submitted", () => {
    expect(refundDeadline(new Date("2026-06-10T09:00:00Z")).toISOString()).toBe("2026-06-24T09:00:00.000Z");
  });
});

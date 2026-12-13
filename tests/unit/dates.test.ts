import { describe, expect, it } from "vitest";
import { addDays, startOfDayInZone, weekdayOf, ymdInZone, ymdKey } from "@/domain/dates";

describe("time-zone date maths", () => {
  it("reads the calendar date in the given zone, not in UTC", () => {
    expect(ymdKey(ymdInZone(new Date("2026-06-30T23:30:00Z"), "Europe/Brussels"))).toBe("2026-07-01");
    expect(ymdKey(ymdInZone(new Date("2026-06-30T23:30:00Z"), "UTC"))).toBe("2026-06-30");
  });

  it("finds local midnight across the spring DST change", () => {
    expect(startOfDayInZone({ y: 2026, m: 3, d: 29 }, "Europe/Brussels").toISOString()).toBe("2026-03-28T23:00:00.000Z");
    expect(startOfDayInZone({ y: 2026, m: 3, d: 30 }, "Europe/Brussels").toISOString()).toBe("2026-03-29T22:00:00.000Z");
  });

  it("finds local midnight across the autumn DST change", () => {
    expect(startOfDayInZone({ y: 2026, m: 10, d: 25 }, "Europe/Brussels").toISOString()).toBe("2026-10-24T22:00:00.000Z");
    expect(startOfDayInZone({ y: 2026, m: 10, d: 26 }, "Europe/Brussels").toISOString()).toBe("2026-10-25T23:00:00.000Z");
  });

  it("works for zones west of UTC", () => {
    expect(startOfDayInZone({ y: 2026, m: 6, d: 1 }, "America/New_York").toISOString()).toBe("2026-06-01T04:00:00.000Z");
  });

  it("adds days across month and year ends and knows weekdays", () => {
    expect(ymdKey(addDays({ y: 2026, m: 12, d: 30 }, 3))).toBe("2027-01-02");
    expect(weekdayOf({ y: 2026, m: 12, d: 13 })).toBe(0); // Sunday
  });
});

import {
  type Ymd,
  addDays,
  isWeekend,
  startOfDayInZone,
  ymdInZone,
} from "./dates";
import { type HolidayCalendar, EU_COMMON_CALENDAR } from "./holidays";

/** Length of the statutory withdrawal period, in days (Directive 2011/83/EU, Art. 9(1)). */
export const WITHDRAWAL_PERIOD_DAYS = 14;
/** Refund deadline after the trader is informed of the decision (Art. 13(1)). */
export const REFUND_PERIOD_DAYS = 14;

export interface WindowOptions {
  timeZone: string;
  calendar?: HolidayCalendar;
}

export type WithdrawalWindow =
  | {
      /** At least one item has not been delivered yet: the period has not started, withdrawal is allowed. */
      state: "not_started";
    }
  | {
      state: "running";
      lastDeliveredAt: Date;
      /** 14 days after the last delivery, before any weekend/holiday roll-over. */
      rawEndsOn: Ymd;
      /** Last day on which a withdrawal is timely (after roll-over). */
      endsOn: Ymd;
      /** First instant at which the period is over (start of the day after `endsOn`). Exclusive. */
      expiresAt: Date;
    };

/** Next day that is neither a weekend nor a public holiday, starting from `ymd` itself. */
export function rollToWorkingDay(ymd: Ymd, calendar: HolidayCalendar): Ymd {
  let day = ymd;
  while (isWeekend(day) || calendar.isHoliday(day)) day = addDays(day, 1);
  return day;
}

/**
 * The withdrawal window of an order: it ends 14 days after delivery of the LAST item. If the last
 * day is a Saturday, Sunday or public holiday it extends to the next working day (Regulation (EEC,
 * Euratom) No 1182/71, Art. 3(4), applied via recital 41 of Directive 2011/83/EU).
 * Delivery day itself is not counted (Reg. 1182/71, Art. 3(1)), so delivery on day D ends on D+14.
 *
 * `deliveredAts` has one entry per order item; any `null` means the order is not fully delivered.
 */
export function computeWindow(
  deliveredAts: ReadonlyArray<Date | null>,
  options: WindowOptions,
): WithdrawalWindow {
  const calendar = options.calendar ?? EU_COMMON_CALENDAR;
  if (deliveredAts.length === 0 || deliveredAts.some((d) => d === null)) {
    return { state: "not_started" };
  }
  const delivered = deliveredAts as Date[];
  const lastDeliveredAt = new Date(Math.max(...delivered.map((d) => d.getTime())));
  const deliveryDay = ymdInZone(lastDeliveredAt, options.timeZone);
  const rawEndsOn = addDays(deliveryDay, WITHDRAWAL_PERIOD_DAYS);
  const endsOn = rollToWorkingDay(rawEndsOn, calendar);
  const expiresAt = startOfDayInZone(addDays(endsOn, 1), options.timeZone);
  return { state: "running", lastDeliveredAt, rawEndsOn, endsOn, expiresAt };
}

/**
 * Timeliness is judged by the time the withdrawal statement was SUBMITTED (Art. 11a(5)),
 * never by when it is processed, emailed or turned into a return.
 */
export function isTimely(window: WithdrawalWindow, submittedAt: Date): boolean {
  if (window.state === "not_started") return true; // withdrawal before delivery is allowed
  return submittedAt.getTime() < window.expiresAt.getTime();
}

/** Refund is due 14 days from the day the withdrawal was communicated (Art. 13(1)). */
export function refundDeadline(submittedAt: Date): Date {
  return new Date(submittedAt.getTime() + REFUND_PERIOD_DAYS * 24 * 60 * 60 * 1000);
}

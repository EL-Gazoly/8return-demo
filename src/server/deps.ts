import type { PrismaClient } from "@prisma/client";
import { prisma } from "@/lib/db";
import { getEnv } from "@/lib/env";
import { type HolidayCalendar, EU_COMMON_CALENDAR } from "@/domain/holidays";
import { type EmailSender, getEmailSender } from "./email";
import { type RecordEvent, recordEvent } from "./events";

/** Everything the services need from the outside world, injectable for tests and seeding. */
export interface Deps {
  db: PrismaClient;
  now: () => Date;
  email: EmailSender;
  timeZone: string;
  calendar: HolidayCalendar;
  recordEvent: RecordEvent;
}

export function defaultDeps(overrides: Partial<Deps> = {}): Deps {
  return {
    db: prisma,
    now: () => new Date(),
    get email() {
      return getEmailSender();
    },
    timeZone: getEnv().WINDOW_TIME_ZONE,
    calendar: EU_COMMON_CALENDAR,
    recordEvent,
    ...overrides,
  };
}

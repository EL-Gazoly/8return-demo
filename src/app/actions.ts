"use server";

import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { getEnv } from "@/lib/env";
import { clientIp } from "@/lib/request";
import { lookupSchema } from "@/domain/schemas";
import { findOrderForLookup } from "@/server/lookup";
import { checkRateLimit } from "@/server/rate-limit";
import { clearOrderSession, startOrderSession } from "@/server/session";

export interface LookupState {
  error?: string;
  fieldErrors?: { orderNumber?: string; email?: string };
}

export async function lookupAction(_prev: LookupState, formData: FormData): Promise<LookupState> {
  const env = getEnv();
  // Counted before anything else so that guessing order numbers is throttled per client.
  const limit = checkRateLimit(`lookup:${await clientIp()}`, {
    max: env.LOOKUP_RATE_LIMIT_MAX,
    windowMs: env.LOOKUP_RATE_LIMIT_WINDOW_SECONDS * 1000,
  });
  if (!limit.ok) {
    return { error: `Too many attempts. Please try again in ${limit.retryAfterSeconds} seconds.` };
  }

  const parsed = lookupSchema.safeParse({
    orderNumber: formData.get("orderNumber"),
    email: formData.get("email"),
  });
  if (!parsed.success) {
    const f = parsed.error.flatten().fieldErrors;
    return { fieldErrors: { orderNumber: f.orderNumber?.[0], email: f.email?.[0] } };
  }

  const order = await findOrderForLookup(prisma, parsed.data.orderNumber, parsed.data.email);
  // Same message for "no such order" and "wrong email": the form must not reveal which orders exist.
  if (!order) return { error: "We could not find an order with that number and email address." };

  await startOrderSession(order.id);
  redirect("/order");
}

export async function endSessionAction(): Promise<void> {
  await clearOrderSession();
  redirect("/");
}

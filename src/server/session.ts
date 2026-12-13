import { createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { getEnv } from "@/lib/env";

const COOKIE = "order_session";
export const SESSION_TTL_SECONDS = 30 * 60;

interface Payload {
  o: string; // order id
  exp: number; // unix seconds
}

function mac(body: string, secret: string): string {
  return createHmac("sha256", secret).update(body).digest("base64url");
}

export function signSession(orderId: string, secret: string, nowMs: number = Date.now()): string {
  const payload: Payload = { o: orderId, exp: Math.floor(nowMs / 1000) + SESSION_TTL_SECONDS };
  const body = Buffer.from(JSON.stringify(payload)).toString("base64url");
  return `${body}.${mac(body, secret)}`;
}

export function verifySession(token: string, secret: string, nowMs: number = Date.now()): string | null {
  const [body, sig, ...rest] = token.split(".");
  if (!body || !sig || rest.length > 0) return null;
  const expected = Buffer.from(mac(body, secret));
  const given = Buffer.from(sig);
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return null;
  try {
    const payload = JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as Partial<Payload>;
    if (typeof payload.o !== "string" || typeof payload.exp !== "number") return null;
    if (payload.exp * 1000 < nowMs) return null;
    return payload.o;
  } catch {
    return null;
  }
}

/** The shopper proved they know order number + email: remember that order for 30 minutes. */
export async function startOrderSession(orderId: string): Promise<void> {
  const jar = await cookies();
  jar.set(COOKIE, signSession(orderId, getEnv().SESSION_SECRET), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_TTL_SECONDS,
  });
}

export async function getSessionOrderId(): Promise<string | null> {
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value;
  return token ? verifySession(token, getEnv().SESSION_SECRET) : null;
}

export async function clearOrderSession(): Promise<void> {
  (await cookies()).delete(COOKIE);
}

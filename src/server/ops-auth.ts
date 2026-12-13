import { timingSafeEqual } from "node:crypto";

function safeEqual(a: string, b: string): boolean {
  const ab = Buffer.from(a);
  const bb = Buffer.from(b);
  return ab.length === bb.length && timingSafeEqual(ab, bb);
}

export interface OpsCredentials {
  user: string;
  password: string;
}

/** Verifies an HTTP Basic `Authorization` header. Returns the username on success. */
export function verifyBasicAuth(header: string | null | undefined, expected: OpsCredentials): string | null {
  if (!header?.startsWith("Basic ")) return null;
  let decoded: string;
  try {
    decoded = Buffer.from(header.slice(6), "base64").toString("utf8");
  } catch {
    return null;
  }
  const idx = decoded.indexOf(":");
  if (idx < 0) return null;
  const user = decoded.slice(0, idx);
  const password = decoded.slice(idx + 1);
  // Evaluate both comparisons to avoid leaking which one failed.
  const okUser = safeEqual(user, expected.user);
  const okPass = safeEqual(password, expected.password);
  return okUser && okPass ? user : null;
}

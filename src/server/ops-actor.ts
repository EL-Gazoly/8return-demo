import { headers } from "next/headers";
import { getEnv } from "@/lib/env";
import { verifyBasicAuth } from "./ops-auth";

/** Defence in depth for ops server actions: re-verify the Basic credentials and name the actor. */
export async function requireOpsActor(): Promise<string> {
  const env = getEnv();
  const user = verifyBasicAuth((await headers()).get("authorization"), {
    user: env.OPS_USER,
    password: env.OPS_PASSWORD,
  });
  if (!user) throw new Error("Unauthorized");
  return `ops:${user}`;
}

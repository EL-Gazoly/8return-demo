import { z } from "zod";
import { isValidTimeZone } from "@/domain/dates";

const envSchema = z.object({
  DATABASE_URL: z.string().min(1),
  SESSION_SECRET: z.string().min(32, "SESSION_SECRET must be at least 32 characters"),
  OPS_USER: z.string().min(1).default("ops"),
  OPS_PASSWORD: z.string().min(8, "OPS_PASSWORD must be at least 8 characters"),
  RESEND_API_KEY: z.string().optional(),
  RESEND_FROM: z.string().default("Returns <returns@example.com>"),
  WINDOW_TIME_ZONE: z.string().default("Europe/Brussels").refine(isValidTimeZone, "Unknown time zone"),
  LOOKUP_RATE_LIMIT_MAX: z.coerce.number().int().positive().default(10),
  LOOKUP_RATE_LIMIT_WINDOW_SECONDS: z.coerce.number().int().positive().default(60),
});

export type Env = z.infer<typeof envSchema>;

let cached: Env | undefined;

/** Validated environment, read lazily so that `next build` does not need secrets. */
export function getEnv(): Env {
  if (!cached) {
    const parsed = envSchema.safeParse(process.env);
    if (!parsed.success) {
      const problems = parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ");
      throw new Error(`Invalid environment (${problems}). Copy .env.example to .env or run \`npm run local\`.`);
    }
    cached = parsed.data;
  }
  return cached;
}

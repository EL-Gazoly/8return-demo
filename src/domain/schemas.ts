import { z } from "zod";
import { isValidTimeZone } from "./dates";

export const REASON_CODES = [
  "damaged",
  "not_as_described",
  "changed_mind",
  "wrong_size",
  "found_cheaper",
  "other",
] as const;
export type ReasonCodeValue = (typeof REASON_CODES)[number];

export const REASON_LABELS: Record<ReasonCodeValue, string> = {
  damaged: "Arrived damaged",
  not_as_described: "Not as described",
  changed_mind: "Changed my mind",
  wrong_size: "Wrong size or fit",
  found_cheaper: "Found it cheaper elsewhere",
  other: "Other",
};

/** "#1001" and "1001" are the same order. */
export function normalizeOrderNumber(input: string): string {
  return `#${input.trim().replace(/^#+/, "").trim()}`;
}

export const lookupSchema = z.object({
  orderNumber: z.string().trim().min(1, "Enter your order number").max(40),
  email: z.string().trim().toLowerCase().email("Enter the email address used for the order").max(254),
});
export type LookupInput = z.infer<typeof lookupSchema>;

/** The reason is OPTIONAL: an empty string, null or a missing key all mean "no reason given". */
const optionalReason = z
  .union([z.enum(REASON_CODES), z.literal(""), z.null()])
  .optional()
  .transform((v) => (v ? v : undefined));

export const submitWithdrawalSchema = z.object({
  orderId: z.string().min(1),
  customerName: z.string().trim().min(1, "Enter your name").max(200),
  confirmationEmail: z.string().trim().toLowerCase().email("Enter a valid email address").max(254),
  items: z
    .array(
      z.object({
        orderItemId: z.string().min(1),
        quantity: z.number().int().min(1).max(10_000),
      }),
    )
    .min(1, "Select at least one item")
    .refine((items) => new Set(items.map((i) => i.orderItemId)).size === items.length, {
      message: "Each item can only appear once",
    }),
  reasonCode: optionalReason,
  locale: z.string().max(35).optional(),
  timeZone: z
    .string()
    .max(64)
    .refine(isValidTimeZone, "Unknown time zone")
    .optional(),
});
export type SubmitWithdrawalInput = z.input<typeof submitWithdrawalSchema>;
export type ParsedSubmitWithdrawal = z.output<typeof submitWithdrawalSchema>;

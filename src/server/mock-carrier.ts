import { createHash } from "node:crypto";

export interface MockLabel {
  labelUrl: string;
  trackingCode: string;
}

/** Mocked carrier integration: no network call, deterministic output, printable label at /label/:id. */
export function createMockLabel(returnId: string): MockLabel {
  const digest = createHash("sha256").update(returnId).digest("hex").slice(0, 12).toUpperCase();
  return { labelUrl: `/label/${returnId}`, trackingCode: `MOCK-${digest}` };
}

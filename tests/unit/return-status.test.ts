import { describe, expect, it } from "vitest";
import {
  type ReturnStatus,
  DomainError,
  allowedNextStatuses,
  assertTransition,
  canTransition,
} from "@/domain/return-status";

const ALL: ReturnStatus[] = ["return_created", "received", "refunded", "rejected"];

describe("rule: return status moves forward only", () => {
  it("allows return_created -> received -> refunded", () => {
    expect(canTransition("return_created", "received")).toBe(true);
    expect(canTransition("received", "refunded")).toBe(true);
  });

  it("allows rejection from return_created and from received", () => {
    expect(canTransition("return_created", "rejected")).toBe(true);
    expect(canTransition("received", "rejected")).toBe(true);
  });

  it("forbids skipping a step and going back", () => {
    expect(canTransition("return_created", "refunded")).toBe(false);
    expect(canTransition("received", "return_created")).toBe(false);
    expect(canTransition("refunded", "received")).toBe(false);
  });

  it("treats refunded and rejected as terminal", () => {
    for (const to of ALL) {
      expect(canTransition("refunded", to)).toBe(false);
      expect(canTransition("rejected", to)).toBe(false);
    }
    expect(allowedNextStatuses("refunded")).toEqual([]);
  });

  it("never allows a self-transition", () => {
    for (const s of ALL) expect(canTransition(s, s)).toBe(false);
  });
});

describe("rule: rejection needs a mandatory reason", () => {
  it.each([undefined, "", "   ", "ab"])("refuses %j", (reason) => {
    expect(() => assertTransition("received", "rejected", reason)).toThrowError(DomainError);
    try {
      assertTransition("received", "rejected", reason);
    } catch (e) {
      expect((e as DomainError).code).toBe("rejection_reason_required");
    }
  });

  it("accepts a real reason, and does not ask for one on other transitions", () => {
    expect(() => assertTransition("received", "rejected", "Item used and damaged")).not.toThrow();
    expect(() => assertTransition("received", "refunded")).not.toThrow();
  });

  it("reports an invalid transition before a missing reason", () => {
    try {
      assertTransition("refunded", "rejected");
    } catch (e) {
      expect((e as DomainError).code).toBe("invalid_transition");
    }
  });
});

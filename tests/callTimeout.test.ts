import { describe, expect, it } from "vitest";
import {
  CALL_TIMEOUT_MS,
  CallTimeoutError,
  withCallTimeout,
} from "../src/transport/callTimeout";
import { isQuotaError } from "../src/transport/quotaRetry";

/**
 * Per attempt timeout coverage. A generateContent promise that never
 * settles must fail the call after a bounded wait instead of stalling
 * the run (the 2026-11-29 proof run lost thirty minutes to one).
 */

describe("withCallTimeout", () => {
  it("passes through a result that settles in time", async () => {
    const value = await withCallTimeout(async () => 42, 1_000);
    expect(value).toBe(42);
  });

  it("rejects with CallTimeoutError when the call never settles", async () => {
    const never = new Promise<string>(() => {});
    await expect(withCallTimeout(() => never, 20)).rejects.toBeInstanceOf(
      CallTimeoutError,
    );
  });

  it("propagates an underlying rejection unchanged", async () => {
    await expect(
      withCallTimeout(async () => {
        throw new Error("sdk said no");
      }, 1_000),
    ).rejects.toThrow("sdk said no");
  });

  it("uses a two minute default bound", () => {
    expect(CALL_TIMEOUT_MS).toBe(120_000);
  });

  it("is not mistaken for a quota error by the quota retry", () => {
    // If it were, a hung call would be retried as if it were a 429
    // instead of surfacing as the call's error.
    expect(isQuotaError(new CallTimeoutError(CALL_TIMEOUT_MS))).toBe(false);
  });
});

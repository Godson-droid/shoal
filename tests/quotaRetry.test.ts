import { describe, expect, it } from "vitest";
import {
  isQuotaError,
  parseRetryDelayMs,
  withQuotaRetry,
} from "../src/transport/quotaRetry";

function fakeSleep() {
  const delays: number[] = [];
  const sleep = async (ms: number) => {
    delays.push(ms);
  };
  return { delays, sleep };
}

const quotaError = (message: string) => new Error(message);

describe("quota retry helper", () => {
  it("succeeds after two quota failures, sleeping the parsed then default delay", async () => {
    const { delays, sleep } = fakeSleep();
    let attempts = 0;
    const result = await withQuotaRetry(
      async () => {
        attempts++;
        if (attempts === 1) {
          throw quotaError(
            "[429] Quota exceeded. Please retry in 10s.",
          );
        }
        if (attempts === 2) {
          throw quotaError(
            "[429] RESOURCE_EXHAUSTED: quota exceeded for metric generate_content_free_tier_requests",
          );
        }
        return "ok";
      },
      { sleep },
    );
    expect(result).toBe("ok");
    expect(attempts).toBe(3);
    // Parsed 10s + 2s buffer, then the 65s default + 2s buffer.
    expect(delays).toEqual([12_000, 67_000]);
  });

  it("propagates a non quota error on the first attempt, without sleeping", async () => {
    const { delays, sleep } = fakeSleep();
    let attempts = 0;
    const boom = new Error("App Check token is invalid");
    await expect(
      withQuotaRetry(
        async () => {
          attempts++;
          throw boom;
        },
        { sleep },
      ),
    ).rejects.toBe(boom);
    expect(attempts).toBe(1);
    expect(delays).toEqual([]);
  });

  it("gives up after the retry cap and throws the last error", async () => {
    const { delays, sleep } = fakeSleep();
    let attempts = 0;
    const last = quotaError("[429] quota exceeded. Please retry in 1s.");
    await expect(
      withQuotaRetry(
        async () => {
          attempts++;
          throw last;
        },
        { sleep },
      ),
    ).rejects.toBe(last);
    // 1 initial attempt + 6 retries (the default cap). The error's 1s
    // hint is under the 10s floor, so every wait is the 65s default
    // plus the 2s buffer (the floor behaviour is covered directly
    // below; this test's substance is the cap and the final throw).
    expect(attempts).toBe(7);
    expect(delays).toEqual([
      67_000, 67_000, 67_000, 67_000, 67_000, 67_000,
    ]);
  });

  it("treats a near zero server hint as unusable and waits the default", async () => {
    const { delays, sleep } = fakeSleep();
    let attempts = 0;
    const result = await withQuotaRetry(
      async () => {
        attempts++;
        if (attempts === 1) {
          // The exact shape seen live: RetryInfo retryDelay "0s".
          throw quotaError(
            '[429] RESOURCE_EXHAUSTED: quota exceeded. RetryInfo retryDelay: "0s"',
          );
        }
        if (attempts === 2) {
          throw quotaError(
            "[429] Quota exceeded. Please retry in 334.9ms.",
          );
        }
        return "ok";
      },
      { sleep },
    );
    expect(result).toBe("ok");
    expect(attempts).toBe(3);
    // Both hints are under the floor: 65s default + 2s buffer, twice.
    expect(delays).toEqual([67_000, 67_000]);
  });

  it("honours a parsed delay of 10s or more as before", async () => {
    const { delays, sleep } = fakeSleep();
    let attempts = 0;
    const result = await withQuotaRetry(
      async () => {
        attempts++;
        if (attempts === 1) {
          throw quotaError(
            "[429] Quota exceeded. Please retry in 55s.",
          );
        }
        return "ok";
      },
      { sleep },
    );
    expect(result).toBe("ok");
    expect(attempts).toBe(2);
    // Parsed 55s + 2s buffer, not replaced by the default.
    expect(delays).toEqual([57_000]);
  });

  it("classifies quota errors and parses retry delays", () => {
    expect(isQuotaError(new Error("[429] Too Many Requests"))).toBe(true);
    expect(isQuotaError(new Error("RESOURCE_EXHAUSTED"))).toBe(true);
    expect(isQuotaError(new Error("Quota exceeded for metric: x"))).toBe(true);
    expect(isQuotaError(new Error("network unreachable"))).toBe(false);
    expect(
      parseRetryDelayMs(new Error("Please retry in 55.617818079s.")),
    ).toBe(55_618);
    expect(
      parseRetryDelayMs(
        new Error('RetryInfo retryDelay: "55s"'),
      ),
    ).toBe(55_000);
    expect(
      parseRetryDelayMs(new Error("Please retry in 334.9ms.")),
    ).toBe(335);
    expect(
      parseRetryDelayMs(new Error('RetryInfo retryDelay: "0s"')),
    ).toBe(0);
    expect(parseRetryDelayMs(new Error("quota exceeded"))).toBeNull();
  });
});

import { describe, expect, it } from "vitest";
import { runEvolution } from "../src/engine/engine";
import { configForPopulation, type EngineEvent } from "../src/engine/types";
import {
  DEFAULT_QUOTA_DEADLINE_MS,
  MAX_QUOTA_DELAY_MS,
  withQuotaRetry,
} from "../src/transport/quotaRetry";
import type { ModelTransport } from "../src/transport/types";

/**
 * Regression tests for the 2026-11-29 silent Spawn stall.
 *
 * Root cause: withQuotaRetry honoured any server supplied retry delay
 * with no upper bound and had no overall deadline. A daily quota
 * RESOURCE_EXHAUSTED error carries a RetryInfo delay until the daily
 * reset, which can be hours; a single logical call could therefore
 * sleep for hours across its retries with no ledger entry and no
 * error, freezing the run in Spawn. These tests use a fake clock:
 * sleep records the requested delay and advances the clock instantly,
 * so "bounded" is asserted on simulated elapsed time.
 */

function fakeClock() {
  let t = 0;
  const delays: number[] = [];
  return {
    delays,
    now: () => t,
    elapsed: () => t,
    sleep: async (ms: number) => {
      delays.push(ms);
      t += ms;
    },
  };
}

const dailyQuotaError = () =>
  new Error(
    '[429] RESOURCE_EXHAUSTED: Quota exceeded for quota metric ' +
      "'generate_content_free_tier_requests' limit: 1000. " +
      'RetryInfo retryDelay: "28799s"',
  );

describe("quota retry bounds", () => {
  it("caps a single server supplied wait at MAX_QUOTA_DELAY_MS", async () => {
    const clock = fakeClock();
    let attempts = 0;
    await expect(
      withQuotaRetry(
        async () => {
          attempts++;
          throw dailyQuotaError();
        },
        { sleep: clock.sleep, now: clock.now },
      ),
    ).rejects.toThrow(/RESOURCE_EXHAUSTED/);
    // Every individual wait is the cap plus the 2s buffer, never the
    // 28,799s the server asked for.
    for (const d of clock.delays) {
      expect(d).toBe(MAX_QUOTA_DELAY_MS + 2_000);
    }
    expect(attempts).toBeGreaterThan(1);
  });

  it("surfaces a permanently 429ing call within the overall deadline", async () => {
    const clock = fakeClock();
    let attempts = 0;
    await expect(
      withQuotaRetry(
        async () => {
          attempts++;
          throw dailyQuotaError();
        },
        { sleep: clock.sleep, now: clock.now },
      ),
    ).rejects.toThrow(/RESOURCE_EXHAUSTED/);
    // Total simulated waiting stays inside the deadline even though
    // the retry cap (6) was not yet reached.
    expect(clock.elapsed()).toBeLessThanOrEqual(DEFAULT_QUOTA_DEADLINE_MS);
    expect(attempts).toBeLessThanOrEqual(7);
  });

  it("also bounds the ordinary default-delay path by the deadline", async () => {
    const clock = fakeClock();
    let attempts = 0;
    const err = new Error("[429] quota exceeded");
    await expect(
      withQuotaRetry(
        async () => {
          attempts++;
          throw err;
        },
        { sleep: clock.sleep, now: clock.now, deadlineMs: 200_000 },
      ),
    ).rejects.toBe(err);
    expect(clock.elapsed()).toBeLessThanOrEqual(200_000);
    // 67s waits: two fit inside 200s (ending at 67s and 134s); a
    // third would end at 201s, past the deadline, so it never
    // happens and the error is thrown after the third attempt.
    expect(clock.delays).toEqual([67_000, 67_000]);
    expect(attempts).toBe(3);
  });
});

describe("engine surfaces a permanently 429ing transport as a run error", () => {
  it("emits one error ledger entry and an error event in bounded simulated time", async () => {
    const clock = fakeClock();
    const transport: ModelTransport = {
      kind: "firebase",
      generate: (req) =>
        withQuotaRetry(
          async () => {
            void req;
            throw dailyQuotaError();
          },
          { sleep: clock.sleep, now: clock.now },
        ),
      probeDevice: async () => ({ status: "unavailable", detail: "test stub" }),
      prepareDevice: async () => {},
    };
    const events: EngineEvent[] = [];
    for await (const ev of runEvolution(
      transport,
      { question: "A hard question that deserves a bred answer?", goal: "A great answer." },
      configForPopulation(24),
    )) {
      events.push(ev);
    }
    const errorEvents = events.filter((e) => e.type === "error");
    expect(errorEvents).toHaveLength(1);
    const ledgerEvents = events.filter((e) => e.type === "ledger");
    expect(ledgerEvents).toHaveLength(1);
    const entry = (ledgerEvents[0] as Extract<EngineEvent, { type: "ledger" }>).entry;
    expect(entry.status).toBe("error");
    expect(entry.stage).toBe("spawn");
    expect(entry.note).toMatch(/RESOURCE_EXHAUSTED/);
    // The whole first logical call stayed inside the deadline.
    expect(clock.elapsed()).toBeLessThanOrEqual(DEFAULT_QUOTA_DEADLINE_MS);
  });
});

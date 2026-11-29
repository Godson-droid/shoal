import { describe, expect, it } from "vitest";
import { RollingRateLimiter } from "../src/transport/rateLimiter";

/** Fake clock: sleep(ms) records the wait and advances time by it. */
function fakeClock() {
  let t = 0;
  const sleeps: number[] = [];
  return {
    now: () => t,
    sleep: async (ms: number) => {
      sleeps.push(ms);
      t += ms;
    },
    sleeps,
    time: () => t,
    advance: (ms: number) => {
      t += ms;
    },
  };
}

describe("rolling rate limiter", () => {
  it("starts 12 calls immediately and delays the 13th until the first is over 60s old", async () => {
    const clock = fakeClock();
    const limiter = new RollingRateLimiter({
      maxStarts: 12,
      windowMs: 60_000,
      now: clock.now,
      sleep: clock.sleep,
    });
    const startedAt: number[] = [];
    for (let i = 0; i < 12; i++) {
      await limiter.acquire();
      startedAt.push(clock.time());
    }
    // The first twelve start at t=0 with no waiting at all.
    expect(startedAt).toEqual(new Array(12).fill(0));
    expect(clock.sleeps).toEqual([]);
    // The thirteenth waits the full window and starts at t=60s, when
    // the first start has aged out of the rolling window.
    await limiter.acquire();
    startedAt.push(clock.time());
    expect(clock.sleeps).toEqual([60_000]);
    expect(startedAt[12]).toBe(60_000);
  });

  it("frees slots as starts age out of the window, not in fixed blocks", async () => {
    const clock = fakeClock();
    const limiter = new RollingRateLimiter({
      maxStarts: 12,
      windowMs: 60_000,
      now: clock.now,
      sleep: clock.sleep,
    });
    // Six starts at t=0, then six more at t=30s: window is full.
    for (let i = 0; i < 6; i++) await limiter.acquire();
    clock.advance(30_000);
    for (let i = 0; i < 6; i++) await limiter.acquire();
    expect(clock.sleeps).toEqual([]);
    // The next start only waits for the t=0 batch to age out (30s),
    // and exactly six slots free up at t=60s.
    const startedAt: number[] = [];
    for (let i = 0; i < 6; i++) {
      await limiter.acquire();
      startedAt.push(clock.time());
    }
    expect(clock.sleeps).toEqual([30_000]);
    expect(startedAt).toEqual(new Array(6).fill(60_000));
    // The t=30s batch still occupies the window, so one more start
    // waits until t=90s.
    await limiter.acquire();
    expect(clock.sleeps).toEqual([30_000, 30_000]);
    expect(clock.time()).toBe(90_000);
  });

  it("serialises concurrent acquisitions so the cap still holds", async () => {
    const clock = fakeClock();
    const limiter = new RollingRateLimiter({
      maxStarts: 12,
      windowMs: 60_000,
      now: clock.now,
      sleep: clock.sleep,
    });
    let resolved = 0;
    await Promise.all(
      new Array(15).fill(0).map(async () => {
        await limiter.acquire();
        resolved++;
      }),
    );
    expect(resolved).toBe(15);
    // Exactly one wait happened: twelve starts filled the window at
    // t=0, the thirteenth waited out the window, and the fourteenth
    // and fifteenth took freed slots at t=60s without waiting again.
    // (Start times are not recorded per caller here: with a fake clock
    // a caller's continuation can run after a later wait has already
    // advanced time, so the sleep log is the reliable evidence.)
    expect(clock.sleeps).toEqual([60_000]);
    expect(clock.time()).toBe(60_000);
  });
});

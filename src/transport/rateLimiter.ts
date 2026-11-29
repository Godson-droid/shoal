/**
 * Proactive pacing for the live Firebase transport.
 *
 * The Gemini Developer API free tier allows only 15 generate_content
 * requests per minute per model. Reactive retry alone cannot beat that
 * cap: a fast run fires two dozen calls in half a minute, and the 429
 * that comes back sometimes carries a near zero retry hint, so a
 * retrying caller just burns its attempts inside the same window.
 * This limiter instead spaces call STARTS so that no more than
 * `maxStarts` calls begin in any rolling `windowMs` window. Callers
 * beyond the cap wait until the oldest start in the window ages out.
 *
 * The limiter is shared across every model the transport uses (hybrid
 * and crown), which is simpler and stays safely under the per model
 * cap. It applies to transport calls regardless of where a call
 * actually lands: on a browser where hybrid calls run on device, the
 * pacing is harmless, it only bounds how fast transport calls start.
 *
 * Pure and unit testable: the clock and the sleep are injectable.
 */

import type { SleepFn } from "./quotaRetry";

export const PACING_MAX_STARTS = 12;
export const PACING_WINDOW_MS = 60_000;

const defaultSleep: SleepFn = (ms) =>
  new Promise((resolve) => setTimeout(resolve, ms));

export interface RateLimiterOptions {
  maxStarts?: number;
  windowMs?: number;
  now?: () => number;
  sleep?: SleepFn;
}

export class RollingRateLimiter {
  private readonly maxStarts: number;
  private readonly windowMs: number;
  private readonly now: () => number;
  private readonly sleep: SleepFn;
  /** Start timestamps still inside the window, oldest first. */
  private starts: number[] = [];
  /** Serialises acquisitions so concurrent callers cannot race. */
  private chain: Promise<void> = Promise.resolve();

  constructor(options: RateLimiterOptions = {}) {
    this.maxStarts = options.maxStarts ?? PACING_MAX_STARTS;
    this.windowMs = options.windowMs ?? PACING_WINDOW_MS;
    this.now = options.now ?? (() => Date.now());
    this.sleep = options.sleep ?? defaultSleep;
  }

  /**
   * Wait until a new call may start without breaking the cap, then
   * record its start. Acquisitions are queued one at a time, so the
   * window accounting stays exact even under concurrent callers.
   */
  async acquire(): Promise<void> {
    const ticket = this.chain.then(() => this.acquireSlot());
    this.chain = ticket.catch(() => {});
    return ticket;
  }

  private async acquireSlot(): Promise<void> {
    for (;;) {
      const t = this.now();
      this.starts = this.starts.filter((s) => t - s < this.windowMs);
      if (this.starts.length < this.maxStarts) {
        this.starts.push(t);
        return;
      }
      // Window full: wait until the oldest start ages out, then
      // re-check (the clock may have moved by more or less than asked).
      const waitMs = this.windowMs - (t - this.starts[0]);
      await this.sleep(Math.max(waitMs, 0));
    }
  }
}

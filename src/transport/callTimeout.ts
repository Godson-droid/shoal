/**
 * Per attempt timeout for live model calls.
 *
 * One failure mode the quota retry and the rate limiter cannot help
 * with: a single generateContent call whose promise never settles.
 * In the 2026-11-29 live proof run, one question sat at 14 calls for
 * thirty minutes because one call never came back, and the whole set
 * stalled behind it. This helper races each individual SDK attempt
 * against a bounded wait: if the attempt has not settled in time it
 * fails with a CallTimeoutError, which is not a quota error, so it
 * surfaces as that call's error instead of hanging the run forever.
 *
 * Honest limit: the Firebase AI Logic web SDK offers no cancellation
 * for an in flight generateContent call, so the underlying request
 * may still complete in the background after a timeout. What the
 * timeout guarantees is that Shoal stops waiting on it.
 */

export const CALL_TIMEOUT_MS = 120_000;

export class CallTimeoutError extends Error {
  constructor(timeoutMs: number) {
    super(`Model call timed out after ${Math.round(timeoutMs / 1000)}s`);
    this.name = "CallTimeoutError";
  }
}

/**
 * Run `start` and reject with CallTimeoutError if the promise it
 * returns has not settled within `timeoutMs`. The timer is always
 * cleared once the race is decided.
 */
export async function withCallTimeout<T>(
  start: () => Promise<T>,
  timeoutMs: number = CALL_TIMEOUT_MS,
): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      start(),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new CallTimeoutError(timeoutMs)), timeoutMs);
      }),
    ]);
  } finally {
    if (timer !== undefined) clearTimeout(timer);
  }
}

/**
 * Quota retry helper for the live Firebase transport.
 *
 * The Gemini Developer API free tier allows only 15 generate_content
 * requests per minute per model. When the on device model is unavailable
 * and hybrid stages fall back to the cloud, a full Shoal run makes far
 * more calls than that in a minute, so the run used to die on the first
 * 429. This helper retries ONLY quota errors, honouring the retry delay
 * the server asks for, inside a single transport call: the engine still
 * records exactly one ledger entry per call, with latency covering the
 * waits. Every other error propagates immediately, unchanged.
 *
 * One server behaviour shapes the floor below: a 429 for this quota
 * sometimes carries a near zero retry hint ("Please retry in 334.9ms",
 * RetryInfo retryDelay "0s"). Retrying that fast just burns the retry
 * cap inside the same minute window, so any parsed delay under
 * MIN_QUOTA_DELAY_MS is treated as unusable for a per minute quota and
 * the default wait is used instead. The transport's proactive pacing
 * (see rateLimiter.ts) is the main defence; this retry is the backstop.
 */

export const DEFAULT_QUOTA_DELAY_MS = 65_000;
export const QUOTA_RETRY_BUFFER_MS = 2_000;
export const MAX_QUOTA_RETRIES = 6;
/** Parsed retry delays below this cannot clear a per minute quota. */
export const MIN_QUOTA_DELAY_MS = 10_000;

export type SleepFn = (ms: number) => Promise<void>;
export type ErrorClassifier = (err: unknown) => boolean;

const defaultSleep: SleepFn = (ms) =>
  new Promise((resolve) => setTimeout(resolve, ms));

function errorText(err: unknown): string {
  if (err instanceof Error) return err.message;
  if (typeof err === "string") return err;
  try {
    return JSON.stringify(err) ?? String(err);
  } catch {
    return String(err);
  }
}

/** True when an error looks like a 429 / quota exhaustion response. */
export function isQuotaError(err: unknown): boolean {
  const text = errorText(err);
  const e = err as { status?: unknown; code?: unknown } | null;
  const status = e && typeof e === "object" ? (e.status ?? e.code) : undefined;
  return (
    status === 429 ||
    status === "429" ||
    status === "RESOURCE_EXHAUSTED" ||
    /\b429\b/.test(text) ||
    /RESOURCE_EXHAUSTED/i.test(text) ||
    /quota/i.test(text)
  );
}

/**
 * Extract the server supplied retry delay in milliseconds, when present.
 * The error message carries it in forms like "Please retry in 55.6s" or
 * a RetryInfo entry with retryDelay "55s" / 55.617s.
 */
export function parseRetryDelayMs(err: unknown): number | null {
  const text = errorText(err);
  // Millisecond forms first: "Please retry in 334.9ms".
  const retryInMs = text.match(/retry in\s+(\d+(?:\.\d+)?)\s*ms/i);
  if (retryInMs) return Math.ceil(parseFloat(retryInMs[1]));
  const retryDelayMs = text.match(
    /retryDelay["']?\s*[:=]\s*["']?(\d+(?:\.\d+)?)\s*ms/i,
  );
  if (retryDelayMs) return Math.ceil(parseFloat(retryDelayMs[1]));
  const retryIn = text.match(/retry in\s+(\d+(?:\.\d+)?)\s*s/i);
  if (retryIn) return Math.ceil(parseFloat(retryIn[1]) * 1000);
  const retryDelay = text.match(
    /retryDelay["']?\s*[:=]\s*["']?(\d+(?:\.\d+)?)\s*s/i,
  );
  if (retryDelay) return Math.ceil(parseFloat(retryDelay[1]) * 1000);
  return null;
}

export interface QuotaRetryOptions {
  sleep?: SleepFn;
  isQuota?: ErrorClassifier;
  maxRetries?: number;
  defaultDelayMs?: number;
  bufferMs?: number;
}

/**
 * Run `thunk`, retrying quota failures up to `maxRetries` times. Each
 * wait is the server supplied delay (or the default when none is given)
 * plus a small buffer so the retry does not land on the window edge.
 * A server supplied delay under MIN_QUOTA_DELAY_MS cannot clear a per
 * minute quota, so the default wait replaces it. Non quota errors, and
 * the last quota error after the cap, are thrown unchanged.
 */
export async function withQuotaRetry<T>(
  thunk: () => Promise<T>,
  options: QuotaRetryOptions = {},
): Promise<T> {
  const sleep = options.sleep ?? defaultSleep;
  const isQuota = options.isQuota ?? isQuotaError;
  const maxRetries = options.maxRetries ?? MAX_QUOTA_RETRIES;
  const defaultDelayMs = options.defaultDelayMs ?? DEFAULT_QUOTA_DELAY_MS;
  const bufferMs = options.bufferMs ?? QUOTA_RETRY_BUFFER_MS;

  let retries = 0;
  for (;;) {
    try {
      return await thunk();
    } catch (err) {
      if (!isQuota(err) || retries >= maxRetries) throw err;
      retries++;
      const parsed = parseRetryDelayMs(err);
      const base =
        parsed === null || parsed < MIN_QUOTA_DELAY_MS
          ? defaultDelayMs
          : parsed;
      await sleep(base + bufferMs);
    }
  }
}

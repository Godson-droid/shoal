import { describe, expect, it } from "vitest";
import { MAX_PARSE_ATTEMPTS, runEvolution } from "../src/engine/engine";
import {
  configForPopulation,
  type EngineEvent,
  type RunReport,
} from "../src/engine/types";
import { FakeTransport } from "../src/transport/FakeTransport";
import type {
  GenerateRequest,
  GenerateResult,
  ModelTransport,
} from "../src/transport/types";

/**
 * Parse retry coverage. In the 2026-11-29 live proof run, two
 * questions died because a model reply arrived as truncated JSON and
 * the engine had no way to ask again. These tests pin the fix: a
 * reply that fails to parse is retried with a fresh generate call,
 * up to MAX_PARSE_ATTEMPTS attempts per logical call, and the ledger
 * still records exactly one entry per logical call.
 */

const INPUT = {
  question: "How should a small studio grow?",
  goal: "A plan with numbers.",
};
// Population 12: 12 spawn + 3 score + 9 breed + 2 crown = 26 logical calls.
const CONFIG = configForPopulation(12);
const LOGICAL_CALLS = 26;

/** A truncated reply in the exact shape of the live failures. */
const MALFORMED = '{"title": "Half a reply", "angle": "the string never ends';

class ScriptedTransport implements ModelTransport {
  readonly kind = "fake" as const;
  calls = 0;
  constructor(
    private inner: ModelTransport,
    private corrupt: (req: GenerateRequest, callIndex: number) => string | null,
  ) {}
  async generate(req: GenerateRequest): Promise<GenerateResult> {
    this.calls++;
    const bad = this.corrupt(req, this.calls);
    if (bad !== null) {
      return {
        text: bad,
        requestedMode: req.mode,
        actualMode: "demo",
        latencyMs: 1,
      };
    }
    return this.inner.generate(req);
  }
  probeDevice() {
    return this.inner.probeDevice();
  }
  prepareDevice() {
    return this.inner.prepareDevice();
  }
}

class FailingTransport implements ModelTransport {
  readonly kind = "fake" as const;
  calls = 0;
  async generate(): Promise<GenerateResult> {
    this.calls++;
    throw new Error("network down");
  }
  probeDevice() {
    return Promise.resolve({ status: "unknown" as const, detail: "n/a" });
  }
  prepareDevice() {
    return Promise.resolve();
  }
}

async function collect(transport: ModelTransport) {
  const events: EngineEvent[] = [];
  let report: RunReport | undefined;
  let error: string | undefined;
  for await (const ev of runEvolution(transport, INPUT, CONFIG)) {
    events.push(ev);
    if (ev.type === "run_completed") report = ev.report;
    if (ev.type === "error") error = ev.message;
  }
  const ledgerEvents = events.filter((e) => e.type === "ledger");
  return { events, report, error, ledgerEvents };
}

describe("parse retry", () => {
  it("recovers when the first reply is malformed JSON", async () => {
    const transport = new ScriptedTransport(new FakeTransport(), (_req, n) =>
      n === 1 ? MALFORMED : null,
    );
    const { report, error } = await collect(transport);
    expect(error).toBeUndefined();
    expect(report).toBeDefined();
    // One extra generate call for the retry, run completes normally.
    expect(transport.calls).toBe(LOGICAL_CALLS + 1);
    expect(report!.candidates).toHaveLength(12 + 6 + 3);
  });

  it("keeps exactly one ledger entry per logical call across a retry", async () => {
    const transport = new ScriptedTransport(new FakeTransport(), (_req, n) =>
      n === 1 ? MALFORMED : null,
    );
    const { report } = await collect(transport);
    expect(report).toBeDefined();
    expect(report!.ledger).toHaveLength(LOGICAL_CALLS);
    expect(report!.totals.totalCalls).toBe(LOGICAL_CALLS);
    const retried = report!.ledger.filter(
      (e) => e.stage === "spawn" && e.candidateIds.includes("g0-0"),
    );
    expect(retried).toHaveLength(1);
    expect(retried[0].status).toBe("ok");
  });

  it("retries a malformed score reply as well as a spawn reply", async () => {
    let scoreSeen = 0;
    const transport = new ScriptedTransport(new FakeTransport(), (req) => {
      if (req.purpose === "score" && scoreSeen++ === 0) return MALFORMED;
      return null;
    });
    const { report, error } = await collect(transport);
    expect(error).toBeUndefined();
    expect(report).toBeDefined();
    expect(transport.calls).toBe(LOGICAL_CALLS + 1);
    expect(report!.ledger).toHaveLength(LOGICAL_CALLS);
  });

  it("surfaces the parse error after the attempt cap, with one error entry", async () => {
    const transport = new ScriptedTransport(new FakeTransport(), (req) =>
      req.purpose === "spawn" ? MALFORMED : null,
    );
    const { report, error, ledgerEvents } = await collect(transport);
    expect(report).toBeUndefined();
    expect(error).toContain(
      `Reply failed to parse after ${MAX_PARSE_ATTEMPTS} attempts`,
    );
    expect(transport.calls).toBe(MAX_PARSE_ATTEMPTS);
    expect(ledgerEvents).toHaveLength(1);
    const entry = ledgerEvents[0].type === "ledger" ? ledgerEvents[0].entry : null;
    expect(entry?.status).toBe("error");
    expect(entry?.stage).toBe("spawn");
  });

  it("does not retry transport level failures", async () => {
    const transport = new FailingTransport();
    const { report, error, ledgerEvents } = await collect(transport);
    expect(report).toBeUndefined();
    expect(error).toBe("network down");
    expect(transport.calls).toBe(1);
    expect(ledgerEvents).toHaveLength(1);
  });
});

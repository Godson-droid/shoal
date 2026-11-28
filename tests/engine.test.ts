import { describe, expect, it } from "vitest";
import { runEvolution, pickParents } from "../src/engine/engine";
import { Ledger } from "../src/engine/ledger";
import { parseScores, totalScore } from "../src/engine/prompts";
import {
  DEFAULT_CONFIG,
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

class CountingTransport implements ModelTransport {
  readonly kind = "fake" as const;
  calls = 0;
  constructor(private inner: ModelTransport) {}
  async generate(req: GenerateRequest): Promise<GenerateResult> {
    this.calls++;
    return this.inner.generate(req);
  }
  probeDevice() {
    return this.inner.probeDevice();
  }
  prepareDevice() {
    return this.inner.prepareDevice();
  }
}

async function runToReport(transport: ModelTransport, config = DEFAULT_CONFIG) {
  const events: EngineEvent[] = [];
  let report: RunReport | undefined;
  for await (const ev of runEvolution(
    transport,
    { question: "How should a small studio grow?", goal: "A plan with numbers." },
    config,
  )) {
    events.push(ev);
    if (ev.type === "run_completed") report = ev.report;
    if (ev.type === "error") throw new Error(ev.message);
  }
  if (!report) throw new Error("Run produced no report");
  return { events, report };
}

describe("evolution engine with the fake transport", () => {
  it("spawns and breeds the configured populations per generation", async () => {
    const { report } = await runToReport(new FakeTransport());
    const byGen = (g: number) => report.candidates.filter((c) => c.generation === g);
    expect(byGen(0)).toHaveLength(24);
    expect(byGen(1)).toHaveLength(12);
    expect(byGen(2)).toHaveLength(6);
    expect(report.totals.spawned).toBe(24);
    expect(report.totals.bred).toBe(18);
  });

  it("gives every bred child exactly two parents from the previous survivors", async () => {
    const { report } = await runToReport(new FakeTransport());
    const survivorsOf = (g: number) =>
      new Set(
        report.candidates
          .filter((c) => c.generation === g && c.fate !== "culled")
          .map((c) => c.id),
      );
    for (const child of report.candidates.filter((c) => c.generation > 0)) {
      expect(child.parentIds).toHaveLength(2);
      expect(child.parentIds[0]).not.toBe(child.parentIds[1]);
      const pool = survivorsOf(child.generation - 1);
      for (const pid of child.parentIds) expect(pool.has(pid)).toBe(true);
    }
  });

  it("culls to exactly the configured survivor counts", async () => {
    const { report } = await runToReport(new FakeTransport());
    const alive = (g: number) =>
      report.candidates.filter((c) => c.generation === g && c.fate !== "culled").length;
    expect(alive(0)).toBe(DEFAULT_CONFIG.survivors[0]);
    expect(alive(1)).toBe(DEFAULT_CONFIG.survivors[1]);
    expect(alive(2)).toBe(DEFAULT_CONFIG.finalists);
    expect(report.totals.culled).toBe(24 - 8 + (12 - 4) + (6 - 2));
    const winner = report.candidates.find((c) => c.id === report.winnerId);
    expect(winner?.fate).toBe("winner");
  });

  it("keeps the highest scores when culling", async () => {
    const { report } = await runToReport(new FakeTransport());
    for (const g of [0, 1, 2]) {
      const gen = report.candidates.filter((c) => c.generation === g);
      const keptMin = Math.min(
        ...gen.filter((c) => c.fate !== "culled").map((c) => c.scores?.total ?? 0),
      );
      const culledMax = Math.max(
        ...gen.filter((c) => c.fate === "culled").map((c) => c.scores?.total ?? 0),
        -1,
      );
      expect(keptMin).toBeGreaterThanOrEqual(culledMax);
    }
  });

  it("writes exactly one ledger entry per transport call", async () => {
    const counting = new CountingTransport(new FakeTransport());
    const { report } = await runToReport(counting);
    expect(report.ledger).toHaveLength(counting.calls);
    expect(report.totals.totalCalls).toBe(counting.calls);
    // 24 spawn + 3 score + 18 breed + 2 crown
    expect(counting.calls).toBe(47);
    const seqs = report.ledger.map((e) => e.seq);
    expect(seqs).toEqual([...seqs].sort((a, b) => a - b));
    expect(new Set(seqs).size).toBe(seqs.length);
  });

  it("never spends more than two cloud calls per run", async () => {
    const { report } = await runToReport(new FakeTransport());
    const cloudRequested = report.ledger.filter((e) => e.requestedMode === "cloud");
    expect(cloudRequested.length).toBeLessThanOrEqual(2);
    expect(report.totals.crownCloudCalls).toBe(cloudRequested.length);
    const cloudActual = report.ledger.filter((e) => e.actualMode === "cloud");
    expect(cloudActual).toHaveLength(0); // fake transport serves demo mode only
    expect(report.totals.demoCalls).toBe(report.totals.totalCalls);
  });

  it("is deterministic across runs", async () => {
    const a = await runToReport(new FakeTransport());
    const b = await runToReport(new FakeTransport());
    expect(a.report.winnerId).toBe(b.report.winnerId);
    expect(a.report.winnerTitle).toBe(b.report.winnerTitle);
    expect(a.report.deliverable).toBe(b.report.deliverable);
    expect(a.report.candidates.map((c) => c.title)).toEqual(
      b.report.candidates.map((c) => c.title),
    );
    expect(a.report.candidates.map((c) => c.scores?.total)).toEqual(
      b.report.candidates.map((c) => c.scores?.total),
    );
  });

  it("scales the run shape with configForPopulation", async () => {
    const config = configForPopulation(12);
    expect(config.survivors).toEqual([4, 2]);
    const { report } = await runToReport(new FakeTransport(), config);
    expect(report.candidates.filter((c) => c.generation === 0)).toHaveLength(12);
    const finalists = report.candidates.filter(
      (c) => c.generation === 2 && c.fate !== "culled",
    );
    expect(finalists).toHaveLength(2);
  });
});

describe("pickParents", () => {
  it("always returns two distinct members of the survivor set", () => {
    for (let s = 2; s <= 9; s++) {
      const survivors = Array.from({ length: s }, (_, i) => `s${i}`);
      for (let k = 0; k < 40; k++) {
        const [a, b] = pickParents(survivors, k);
        expect(a).not.toBe(b);
        expect(survivors).toContain(a);
        expect(survivors).toContain(b);
      }
    }
  });
});

describe("ledger", () => {
  it("is append only with increasing sequence numbers", () => {
    const ledger = new Ledger();
    const e1 = ledger.append({
      at: "2026-11-28T00:00:00.000Z",
      stage: "spawn",
      generation: 0,
      candidateIds: ["g0-0"],
      requestedMode: "on_device",
      actualMode: "demo",
      latencyMs: 1,
      status: "ok",
    });
    const e2 = ledger.append({
      at: "2026-11-28T00:00:01.000Z",
      stage: "spawn",
      generation: 0,
      candidateIds: ["g0-1"],
      requestedMode: "on_device",
      actualMode: "demo",
      latencyMs: 2,
      status: "ok",
    });
    expect(e1.seq).toBe(1);
    expect(e2.seq).toBe(2);
    expect(ledger.length).toBe(2);
    const copy = ledger.all();
    copy.pop();
    expect(ledger.length).toBe(2);
  });
});

describe("score parsing", () => {
  it("weights the rubric and defaults missing candidates to zero", () => {
    expect(totalScore({ fit: 100, novelty: 100, feasibility: 100, impact: 100 })).toBe(100);
    expect(totalScore({ fit: 100, novelty: 0, feasibility: 0, impact: 0 })).toBe(35);
    const map = parseScores(
      'noise before {"scores":[{"id":"g0-0","fit":80,"novelty":60,"feasibility":40,"impact":20}]} noise after',
      ["g0-0", "g0-1"],
    );
    expect(map.get("g0-0")?.total).toBe(28 + 15 + 8 + 4);
    expect(map.get("g0-1")?.total).toBe(0);
  });
});

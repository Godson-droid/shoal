import type { ModelTransport } from "../transport/types";
import { Ledger } from "./ledger";
import { LENSES } from "./lenses";
import {
  breedPrompt,
  crownJudgePrompt,
  crownWritePrompt,
  MUTATION_TWISTS,
  parseCandidate,
  parseCrown,
  parseScores,
  scorePrompt,
  spawnPrompt,
} from "./prompts";
import {
  childrenForGeneration,
  type Candidate,
  type EngineEvent,
  type LedgerEntry,
  type RunConfig,
  type RunInput,
  type RunReport,
  type Stage,
} from "./types";

/**
 * Deterministic survivor pairing. Child k takes survivor k mod S as its
 * first parent and a survivor offset by 1..S-1 as its second, so every
 * child has exactly two distinct parents, both from the survivor set.
 */
export function pickParents<T>(survivors: T[], k: number): [T, T] {
  const s = survivors.length;
  if (s < 2) throw new Error("Breeding needs at least two survivors");
  const a = survivors[k % s];
  const offset = 1 + (k % (s - 1));
  const b = survivors[(k + offset) % s];
  return [a, b];
}

interface CallOutcome {
  text: string;
  entry: LedgerEntry;
}

export async function* runEvolution(
  transport: ModelTransport,
  input: RunInput,
  config: RunConfig,
): AsyncGenerator<EngineEvent> {
  const ledger = new Ledger();
  const startedAt = new Date();
  const startMs = Date.now();
  const allCandidates: Candidate[] = [];
  let crownCloudCalls = 0;

  yield { type: "run_started", config };

  async function call(args: {
    stage: Stage;
    generation: number;
    candidateIds: string[];
    mode: "on_device" | "cloud";
    prompt: string;
  }): Promise<CallOutcome> {
    if (args.mode === "cloud") crownCloudCalls++;
    try {
      const result = await transport.generate({
        prompt: args.prompt,
        mode: args.mode,
        purpose: args.stage,
      });
      const entry = ledger.append({
        at: new Date().toISOString(),
        stage: args.stage,
        generation: args.generation,
        candidateIds: args.candidateIds,
        requestedMode: args.mode,
        actualMode: result.actualMode,
        latencyMs: Math.round(result.latencyMs),
        status: "ok",
      });
      return { text: result.text, entry };
    } catch (err) {
      const entry = ledger.append({
        at: new Date().toISOString(),
        stage: args.stage,
        generation: args.generation,
        candidateIds: args.candidateIds,
        requestedMode: args.mode,
        actualMode: "error",
        latencyMs: 0,
        status: "error",
        note: err instanceof Error ? err.message : String(err),
      });
      throw Object.assign(new Error(entry.note ?? "Model call failed"), { entry });
    }
  }

  /** Run one call and stream its ledger entry before returning the text. */
  async function* callStreamed(args: Parameters<typeof call>[0]): AsyncGenerator<EngineEvent, string> {
    try {
      const { text, entry } = await call(args);
      yield { type: "ledger", entry };
      return text;
    } catch (err) {
      const entry = (err as { entry?: LedgerEntry }).entry;
      if (entry) yield { type: "ledger", entry };
      throw err;
    }
  }

  try {
    /* ---------------- Generation 0: spawn ---------------- */
    yield { type: "stage", stage: "spawn", generation: 0 };
    let current: Candidate[] = [];
    for (let i = 0; i < config.population; i++) {
      const lens = LENSES[i % LENSES.length];
      const id = `g0-${i}`;
      const text = yield* callStreamed({
        stage: "spawn",
        generation: 0,
        candidateIds: [id],
        mode: "on_device",
        prompt: spawnPrompt(input, lens, id),
      });
      const parsed = parseCandidate(text);
      const candidate: Candidate = {
        id,
        generation: 0,
        lens: lens.name,
        title: parsed.title,
        angle: parsed.angle,
        sketch: parsed.sketch,
        promise: parsed.promise,
        parentIds: [],
        fate: "alive",
      };
      current.push(candidate);
      allCandidates.push(candidate);
      yield { type: "candidate_spawned", candidate };
    }

    /* ---------------- Generations: score, cull, breed ---------------- */
    let survivors: Candidate[] = current;
    for (let gen = 0; gen < config.generations; gen++) {
      yield { type: "stage", stage: "score", generation: gen };
      const scoreText = yield* callStreamed({
        stage: "score",
        generation: gen,
        candidateIds: survivors.map((c) => c.id),
        mode: "on_device",
        prompt: scorePrompt(input, survivors),
      });
      const scores = parseScores(scoreText, survivors.map((c) => c.id));
      for (const c of survivors) c.scores = scores.get(c.id);
      yield {
        type: "scored",
        generation: gen,
        candidates: survivors.map((c) => ({ ...c })),
      };

      const isLast = gen === config.generations - 1;
      const keep = isLast ? config.finalists : config.survivors[gen];
      const ranked = [...survivors].sort(
        (a, b) =>
          (b.scores?.total ?? 0) - (a.scores?.total ?? 0) || a.id.localeCompare(b.id),
      );
      const kept = ranked.slice(0, keep);
      const culled = ranked.slice(keep);
      for (const c of culled) c.fate = "culled";
      for (const c of kept) c.fate = isLast ? "finalist" : "alive";
      yield {
        type: "culled",
        generation: gen,
        culledIds: culled.map((c) => c.id),
        survivorIds: kept.map((c) => c.id),
      };
      survivors = kept;

      if (isLast) break;

      yield { type: "stage", stage: "breed", generation: gen + 1 };
      const childCount = childrenForGeneration(survivors.length);
      const children: Candidate[] = [];
      for (let k = 0; k < childCount; k++) {
        const [parentA, parentB] = pickParents(survivors, k);
        const childId = `g${gen + 1}-${k}`;
        const twist = MUTATION_TWISTS[k % MUTATION_TWISTS.length];
        const text = yield* callStreamed({
          stage: "breed",
          generation: gen + 1,
          candidateIds: [childId],
          mode: "on_device",
          prompt: breedPrompt(input, parentA, parentB, childId, twist),
        });
        const parsed = parseCandidate(text);
        const child: Candidate = {
          id: childId,
          generation: gen + 1,
          lens: "Breed",
          title: parsed.title,
          angle: parsed.angle,
          sketch: parsed.sketch,
          promise: parsed.promise,
          parentIds: [parentA.id, parentB.id],
          mutation: twist,
          fate: "alive",
        };
        children.push(child);
        allCandidates.push(child);
        yield { type: "candidate_bred", candidate: child };
      }
      survivors = children;
    }

    /* ---------------- Crown ---------------- */
    const finalists = survivors;
    yield { type: "stage", stage: "crown_judge", generation: config.generations - 1 };
    const judgeText = yield* callStreamed({
      stage: "crown_judge",
      generation: config.generations - 1,
      candidateIds: finalists.map((c) => c.id),
      mode: "cloud",
      prompt: crownJudgePrompt(input, finalists),
    });
    const crown = parseCrown(judgeText, finalists.map((c) => c.id));
    const winner = finalists.find((c) => c.id === crown.winnerId)!;
    const runnerUp = finalists.find((c) => c.id !== crown.winnerId)!;
    winner.fate = "winner";
    if (runnerUp) runnerUp.fate = "runner_up";
    yield {
      type: "crown",
      winnerId: winner.id,
      runnerUpId: runnerUp?.id ?? "",
      why: crown.why,
      inherited: crown.inherited,
    };

    yield { type: "stage", stage: "crown_write", generation: config.generations - 1 };
    const deliverable = yield* callStreamed({
      stage: "crown_write",
      generation: config.generations - 1,
      candidateIds: [winner.id],
      mode: "cloud",
      prompt: crownWritePrompt(input, winner, crown.why, crown.inherited),
    });
    yield { type: "deliverable", text: deliverable };

    /* ---------------- Report ---------------- */
    const byId = new Map(allCandidates.map((c) => [c.id, c]));
    const lineage: string[] = [];
    const walk = (c: Candidate) => {
      for (const pid of c.parentIds) {
        const p = byId.get(pid);
        if (p) {
          lineage.push(`${p.title} (${p.id})`);
          walk(p);
        }
      }
    };
    walk(winner);

    const entries = ledger.all();
    const report: RunReport = {
      question: input.question,
      goal: input.goal,
      transport: transport.kind,
      startedAt: startedAt.toISOString(),
      endedAt: new Date().toISOString(),
      durationMs: Date.now() - startMs,
      config,
      totals: {
        spawned: allCandidates.filter((c) => c.generation === 0).length,
        bred: allCandidates.filter((c) => c.generation > 0).length,
        culled: allCandidates.filter((c) => c.fate === "culled").length,
        totalCalls: entries.length,
        onDeviceCalls: entries.filter((e) => e.actualMode === "on_device").length,
        cloudCalls: entries.filter((e) => e.actualMode === "cloud").length,
        demoCalls: entries.filter((e) => e.actualMode === "demo").length,
        crownCloudCalls,
      },
      winnerId: winner.id,
      winnerTitle: winner.title,
      winnerLineage: lineage,
      whyItWon: crown.why,
      inherited: crown.inherited,
      deliverable,
      candidates: allCandidates,
      ledger: entries,
    };
    yield { type: "run_completed", report };
  } catch (err) {
    yield {
      type: "error",
      message: err instanceof Error ? err.message : String(err),
    };
  }
}

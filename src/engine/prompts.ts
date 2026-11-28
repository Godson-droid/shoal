import type { Candidate, CandidateScores, RunInput } from "./types";
import type { Lens } from "./lenses";

/**
 * Prompt builders and tolerant parsers. Every stage asks the model for one
 * JSON object or array and nothing else, and the parsers accept that JSON
 * even when it arrives wrapped in prose or code fences, which small on
 * device models do often.
 */

export function spawnPrompt(input: RunInput, lens: Lens, slotId: string): string {
  return [
    `You are one voice in a large population of candidate approaches competing to answer a hard question.`,
    `Question: ${input.question}`,
    `A great answer must achieve: ${input.goal}`,
    `Candidate slot: ${slotId}`,
    `Your assigned lens: ${lens.name}. ${lens.instruction}`,
    `Invent one candidate approach that sees the question strictly through this lens. Be specific and concrete, not generic.`,
    `Reply with a single JSON object and nothing else, in exactly this shape:`,
    `{"title": "short memorable name for the approach", "angle": "the distinctive point of view in one sentence", "sketch": "how it works, in three or four sentences", "promise": "the payoff if it works, in one sentence"}`,
  ].join("\n");
}

export function scorePrompt(input: RunInput, candidates: Candidate[]): string {
  const lines = candidates.map(
    (c) =>
      `ID ${c.id} · ${c.title} · Angle: ${c.angle} · Sketch: ${c.sketch} · Promise: ${c.promise}`,
  );
  return [
    `Score every candidate approach below against the goal. Be a strict judge: spread the scores, reward genuine fit and originality, punish vagueness.`,
    `Question: ${input.question}`,
    `A great answer must achieve: ${input.goal}`,
    `Candidates:`,
    ...lines,
    `Reply with a single JSON object and nothing else, in exactly this shape:`,
    `{"scores": [{"id": "candidate id", "fit": 0, "novelty": 0, "feasibility": 0, "impact": 0}]}`,
    `Each of fit, novelty, feasibility and impact is an integer from 0 to 100. Include every candidate id exactly once.`,
  ].join("\n");
}

export function breedPrompt(
  input: RunInput,
  parentA: Candidate,
  parentB: Candidate,
  childSlotId: string,
  twist: string,
): string {
  return [
    `Two candidate approaches survived selection. Breed them into one stronger child approach.`,
    `Question: ${input.question}`,
    `A great answer must achieve: ${input.goal}`,
    `Parent one (${parentA.id}) · ${parentA.title} · Angle: ${parentA.angle} · Sketch: ${parentA.sketch} · Promise: ${parentA.promise}`,
    `Parent two (${parentB.id}) · ${parentB.title} · Angle: ${parentB.angle} · Sketch: ${parentB.sketch} · Promise: ${parentB.promise}`,
    `Child slot: ${childSlotId}`,
    `Take the strongest mechanism of each parent and fuse them into a single coherent approach, then apply this deliberate twist: ${twist}`,
    `Reply with a single JSON object and nothing else, in exactly this shape:`,
    `{"title": "short memorable name for the child approach", "angle": "its point of view in one sentence", "sketch": "how it works, in three or four sentences", "promise": "the payoff if it works, in one sentence"}`,
  ].join("\n");
}

export const MUTATION_TWISTS: string[] = [
  "make it dramatically simpler, with half the moving parts",
  "make it work with no budget at all",
  "make it ten times faster to first result",
  "aim it at the audience everyone else ignores",
  "make it self sustaining after the first push",
  "strip out the step everyone assumes is necessary",
  "make the weakest participant the biggest winner",
  "turn the main risk into the main selling point",
];

export function crownJudgePrompt(input: RunInput, finalists: Candidate[]): string {
  const lines = finalists.map(
    (c) =>
      `ID ${c.id} · ${c.title} · Angle: ${c.angle} · Sketch: ${c.sketch} · Promise: ${c.promise} · Score: ${c.scores?.total ?? "unscored"}`,
  );
  return [
    `Two finalist approaches remain from a long evolutionary contest. Crown one winner.`,
    `Question: ${input.question}`,
    `A great answer must achieve: ${input.goal}`,
    `Finalists:`,
    ...lines,
    `Judge on which approach would actually deliver the goal in the real world, not which is written best.`,
    `Reply with a single JSON object and nothing else, in exactly this shape:`,
    `{"winnerId": "the winning candidate id", "why": "why it won, in two or three sentences", "inherited": ["strength inherited from its lineage", "another inherited strength"]}`,
  ].join("\n");
}

export function crownWritePrompt(
  input: RunInput,
  winner: Candidate,
  why: string,
  inherited: string[],
): string {
  return [
    `Write the finished deliverable for the winning approach below. This is the final answer a person will act on, so make it complete, concrete and ready to use.`,
    `Question: ${input.question}`,
    `A great answer must achieve: ${input.goal}`,
    `Winning approach: ${winner.title}`,
    `Angle: ${winner.angle}`,
    `Sketch: ${winner.sketch}`,
    `Promise: ${winner.promise}`,
    `Why it won: ${why}`,
    `Strengths it inherited from its lineage: ${inherited.join("; ") || "none recorded"}`,
    `Write the full deliverable now: a clear structure, specific steps, names, numbers and examples where they help, and an honest note on risks. Plain text with line breaks, no JSON.`,
  ].join("\n");
}

/* ------------------------------------------------------------------ */
/* Parsers                                                             */
/* ------------------------------------------------------------------ */

function extractJSON(text: string): unknown {
  const fenced = text.replace(/```(?:json)?/gi, "");
  const start = fenced.search(/[{[]/);
  if (start < 0) throw new Error("No JSON found in model reply");
  const open = fenced[start];
  const close = open === "{" ? "}" : "]";
  const end = fenced.lastIndexOf(close);
  if (end <= start) throw new Error("Unterminated JSON in model reply");
  return JSON.parse(fenced.slice(start, end + 1));
}

export interface ParsedCandidate {
  title: string;
  angle: string;
  sketch: string;
  promise: string;
}

export function parseCandidate(text: string): ParsedCandidate {
  const raw = extractJSON(text) as Record<string, unknown>;
  const pick = (key: string): string => {
    const v = raw[key];
    if (typeof v !== "string" || v.trim().length === 0) {
      throw new Error(`Candidate reply is missing "${key}"`);
    }
    return v.trim();
  };
  return {
    title: pick("title"),
    angle: pick("angle"),
    sketch: pick("sketch"),
    promise: pick("promise"),
  };
}

const WEIGHTS = { fit: 0.35, novelty: 0.25, feasibility: 0.2, impact: 0.2 };

export function totalScore(s: Omit<CandidateScores, "total">): number {
  return Math.round(
    s.fit * WEIGHTS.fit +
      s.novelty * WEIGHTS.novelty +
      s.feasibility * WEIGHTS.feasibility +
      s.impact * WEIGHTS.impact,
  );
}

export function parseScores(
  text: string,
  expectedIds: string[],
): Map<string, CandidateScores> {
  const raw = extractJSON(text) as { scores?: Array<Record<string, unknown>> };
  if (!raw || !Array.isArray(raw.scores)) {
    throw new Error("Score reply has no scores array");
  }
  const clamp = (v: unknown): number => {
    const n = typeof v === "number" ? v : Number(v);
    if (!Number.isFinite(n)) return 0;
    return Math.max(0, Math.min(100, Math.round(n)));
  };
  const map = new Map<string, CandidateScores>();
  for (const row of raw.scores) {
    const id = typeof row.id === "string" ? row.id : "";
    if (!expectedIds.includes(id)) continue;
    const base = {
      fit: clamp(row.fit),
      novelty: clamp(row.novelty),
      feasibility: clamp(row.feasibility),
      impact: clamp(row.impact),
    };
    map.set(id, { ...base, total: totalScore(base) });
  }
  for (const id of expectedIds) {
    if (!map.has(id)) {
      map.set(id, { fit: 0, novelty: 0, feasibility: 0, impact: 0, total: 0 });
    }
  }
  return map;
}

export interface ParsedCrown {
  winnerId: string;
  why: string;
  inherited: string[];
}

export function parseCrown(text: string, finalistIds: string[]): ParsedCrown {
  const raw = extractJSON(text) as Record<string, unknown>;
  const winnerId = typeof raw.winnerId === "string" ? raw.winnerId : "";
  if (!finalistIds.includes(winnerId)) {
    throw new Error(`Crown reply named an unknown winner "${winnerId}"`);
  }
  const why = typeof raw.why === "string" ? raw.why.trim() : "";
  const inherited = Array.isArray(raw.inherited)
    ? raw.inherited.filter((x): x is string => typeof x === "string")
    : [];
  return { winnerId, why, inherited };
}

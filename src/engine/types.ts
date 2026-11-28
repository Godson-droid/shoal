import type { ActualMode, RequestedMode } from "../transport/types";

export interface CandidateScores {
  fit: number;
  novelty: number;
  feasibility: number;
  impact: number;
  total: number;
}

export type CandidateFate = "alive" | "culled" | "finalist" | "winner" | "runner_up";

export interface Candidate {
  id: string;
  generation: number;
  /** Lens name for spawned candidates, "Breed" for bred children. */
  lens: string;
  title: string;
  angle: string;
  sketch: string;
  promise: string;
  parentIds: string[];
  /** The deliberate twist applied when this child was bred, if any. */
  mutation?: string;
  scores?: CandidateScores;
  fate: CandidateFate;
}

export type Stage =
  | "spawn"
  | "score"
  | "breed"
  | "crown_judge"
  | "crown_write";

export interface LedgerEntry {
  seq: number;
  at: string;
  stage: Stage;
  generation: number;
  candidateIds: string[];
  requestedMode: RequestedMode;
  /** Where the call actually ran, or "error" when the call failed. */
  actualMode: ActualMode | "error";
  latencyMs: number;
  status: "ok" | "error";
  note?: string;
}

export interface RunConfig {
  population: number;
  generations: number;
  /** Survivor count after each generation except the last, e.g. [8, 4]. */
  survivors: number[];
  finalists: number;
}

export const DEFAULT_CONFIG: RunConfig = {
  population: 24,
  generations: 3,
  survivors: [8, 4],
  finalists: 2,
};

/** Scale the run shape around a chosen starting population. */
export function configForPopulation(population: number): RunConfig {
  const first = Math.max(4, Math.round(population / 3));
  const second = Math.max(2, Math.round(population / 6));
  return {
    population,
    generations: 3,
    survivors: [first, second],
    finalists: 2,
  };
}

/** Number of children bred into a generation from its survivor count. */
export function childrenForGeneration(survivorCount: number): number {
  return Math.max(2, Math.round(survivorCount * 1.5));
}

export interface RunInput {
  question: string;
  goal: string;
}

export interface RunTotals {
  spawned: number;
  bred: number;
  culled: number;
  totalCalls: number;
  onDeviceCalls: number;
  cloudCalls: number;
  demoCalls: number;
  /** Calls whose requested mode was cloud. The crown budget lives here. */
  crownCloudCalls: number;
}

export interface RunReport {
  question: string;
  goal: string;
  transport: string;
  startedAt: string;
  endedAt: string;
  durationMs: number;
  config: RunConfig;
  totals: RunTotals;
  winnerId: string;
  winnerTitle: string;
  winnerLineage: string[];
  whyItWon: string;
  inherited: string[];
  deliverable: string;
  candidates: Candidate[];
  ledger: LedgerEntry[];
}

export type EngineEvent =
  | { type: "run_started"; config: RunConfig }
  | { type: "stage"; stage: Stage; generation: number }
  | { type: "candidate_spawned"; candidate: Candidate }
  | { type: "candidate_bred"; candidate: Candidate }
  | { type: "scored"; generation: number; candidates: Candidate[] }
  | { type: "culled"; generation: number; culledIds: string[]; survivorIds: string[] }
  | { type: "ledger"; entry: LedgerEntry }
  | { type: "crown"; winnerId: string; runnerUpId: string; why: string; inherited: string[] }
  | { type: "deliverable"; text: string }
  | { type: "run_completed"; report: RunReport }
  | { type: "error"; message: string };

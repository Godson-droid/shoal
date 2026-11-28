import type {
  Candidate,
  LedgerEntry,
  RunConfig,
  RunInput,
  RunReport,
  Stage,
} from "../engine/types";

export interface CullFeedItem {
  id: string;
  title: string;
  total: number;
  generation: number;
}

/**
 * Mutable mirror of a run in progress. The engine event loop folds events
 * into this object synchronously, then publishes a shallow copy to React
 * state so the UI streams without stale closures.
 */
export interface LiveRun {
  status: "idle" | "running" | "done" | "error";
  input?: RunInput;
  config?: RunConfig;
  stage?: Stage;
  candidates: Candidate[];
  ledger: LedgerEntry[];
  cullFeed: CullFeedItem[];
  crown?: { winnerId: string; why: string; inherited: string[] };
  deliverable?: string;
  report?: RunReport;
  error?: string;
  startedAt?: number;
  endedAt?: number;
}

export function emptyLiveRun(): LiveRun {
  return {
    status: "idle",
    candidates: [],
    ledger: [],
    cullFeed: [],
  };
}

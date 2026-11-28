import { AnimatePresence, motion } from "motion/react";
import type { LedgerEntry } from "../engine/types";
import { downloadJSON } from "../lib/download";
import { ModeBadge } from "./bits";

const STAGE_LABELS: Record<string, string> = {
  spawn: "Spawn",
  score: "Score",
  breed: "Breed",
  crown_judge: "Crown · judge",
  crown_write: "Crown · write",
};

export function LedgerDrawer({
  open,
  onClose,
  entries,
  exportName,
}: {
  open: boolean;
  onClose: () => void;
  entries: LedgerEntry[];
  exportName: string;
}) {
  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.div
            className="fixed inset-0 z-40 bg-black/60 backdrop-blur-sm"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
          />
          <motion.aside
            className="fixed top-0 right-0 z-50 flex h-full w-full max-w-xl flex-col border-l border-white/10 bg-[#0a0516]"
            initial={{ x: "100%" }}
            animate={{ x: 0 }}
            exit={{ x: "100%" }}
            transition={{ type: "spring", stiffness: 300, damping: 32 }}
          >
            <div className="flex items-center justify-between border-b border-white/10 px-5 py-4">
              <div>
                <h3 className="font-display text-lg font-semibold">The Ledger</h3>
                <p className="text-xs text-zinc-400">
                  Every model call this run made, and where it actually ran. Nothing is edited after it lands.
                </p>
              </div>
              <div className="flex gap-2">
                <button
                  onClick={() => downloadJSON(exportName, entries)}
                  className="rounded-full border border-violet-300/40 bg-violet-400/10 px-3 py-1.5 text-xs font-semibold text-violet-100 transition hover:bg-violet-400/20"
                >
                  Export JSON
                </button>
                <button
                  onClick={onClose}
                  className="rounded-full border border-white/15 px-3 py-1.5 text-xs font-semibold text-zinc-200 transition hover:bg-white/10"
                >
                  Close
                </button>
              </div>
            </div>
            <div className="scrollbar-thin flex-1 overflow-y-auto px-5 py-3">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="text-zinc-500">
                    <th className="py-2 pr-2 font-medium">#</th>
                    <th className="py-2 pr-2 font-medium">Stage</th>
                    <th className="py-2 pr-2 font-medium">Candidates</th>
                    <th className="py-2 pr-2 font-medium">Asked</th>
                    <th className="py-2 pr-2 font-medium">Ran</th>
                    <th className="py-2 font-medium">Latency</th>
                  </tr>
                </thead>
                <tbody>
                  {entries.map((e) => (
                    <tr key={e.seq} className="border-t border-white/5 align-top">
                      <td className="py-2 pr-2 font-mono text-zinc-400">{e.seq}</td>
                      <td className="py-2 pr-2 whitespace-nowrap">
                        {STAGE_LABELS[e.stage] ?? e.stage}
                        <span className="text-zinc-500"> · gen {e.generation}</span>
                      </td>
                      <td className="py-2 pr-2 font-mono text-[11px] text-zinc-400">
                        {e.candidateIds.length > 3
                          ? `${e.candidateIds.length} candidates`
                          : e.candidateIds.join(", ")}
                      </td>
                      <td className="py-2 pr-2">
                        <ModeBadge mode={e.requestedMode} />
                      </td>
                      <td className="py-2 pr-2">
                        <ModeBadge mode={e.actualMode} />
                      </td>
                      <td className="py-2 font-mono text-zinc-300">
                        {e.status === "error" ? "failed" : `${e.latencyMs} ms`}
                      </td>
                    </tr>
                  ))}
                  {entries.length === 0 && (
                    <tr>
                      <td colSpan={6} className="py-6 text-center text-zinc-500">
                        No calls yet. Start a run and watch this fill.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </motion.aside>
        </>
      )}
    </AnimatePresence>
  );
}

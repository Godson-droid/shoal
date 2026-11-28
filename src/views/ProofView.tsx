import { useMemo, useState } from "react";
import { motion } from "motion/react";
import { runEvolution } from "../engine/engine";
import { PROOF_QUESTIONS } from "../engine/questions";
import { DEFAULT_CONFIG, type RunReport } from "../engine/types";
import type { ModelTransport } from "../transport/types";
import { downloadJSON } from "../lib/download";
import { cn } from "../lib/utils";

interface Row {
  status: "pending" | "running" | "done" | "error";
  report?: RunReport;
  error?: string;
  liveCalls?: number;
}

export function ProofView({
  getTransport,
  prepareTransport,
}: {
  getTransport: () => ModelTransport;
  prepareTransport: () => Promise<void>;
}) {
  const [rows, setRows] = useState<Row[]>(PROOF_QUESTIONS.map(() => ({ status: "pending" })));
  const [running, setRunning] = useState(false);
  const [startedAt, setStartedAt] = useState<string | null>(null);

  const done = rows.filter((r) => r.status === "done");
  const aggregate = useMemo(() => {
    const reports = done.map((r) => r.report!);
    return {
      questions: reports.length,
      spawned: reports.reduce((s, r) => s + r.totals.spawned, 0),
      bred: reports.reduce((s, r) => s + r.totals.bred, 0),
      totalCalls: reports.reduce((s, r) => s + r.totals.totalCalls, 0),
      onDevice: reports.reduce((s, r) => s + r.totals.onDeviceCalls, 0),
      cloud: reports.reduce((s, r) => s + r.totals.cloudCalls, 0),
      demo: reports.reduce((s, r) => s + r.totals.demoCalls, 0),
      crown: reports.reduce((s, r) => s + r.totals.crownCloudCalls, 0),
      avgDurationMs: reports.length
        ? Math.round(reports.reduce((s, r) => s + r.durationMs, 0) / reports.length)
        : 0,
    };
  }, [done]);

  async function runAll() {
    if (running) return;
    setRunning(true);
    setStartedAt(new Date().toISOString());
    setRows(PROOF_QUESTIONS.map(() => ({ status: "pending" })));
    const transport = getTransport();
    try {
      await prepareTransport();
    } catch {
      // Preparation is best effort; the run records what actually happens.
    }
    for (let i = 0; i < PROOF_QUESTIONS.length; i++) {
      const q = PROOF_QUESTIONS[i];
      setRows((prev) => prev.map((r, j) => (j === i ? { status: "running", liveCalls: 0 } : r)));
      let calls = 0;
      try {
        let report: RunReport | undefined;
        for await (const ev of runEvolution(
          transport,
          { question: q.question, goal: q.goal },
          DEFAULT_CONFIG,
        )) {
          if (ev.type === "ledger") {
            calls++;
            setRows((prev) =>
              prev.map((r, j) => (j === i ? { ...r, liveCalls: calls } : r)),
            );
          }
          if (ev.type === "run_completed") report = ev.report;
          if (ev.type === "error") throw new Error(ev.message);
        }
        if (!report) throw new Error("Run ended without a report");
        setRows((prev) => prev.map((r, j) => (j === i ? { status: "done", report } : r)));
      } catch (err) {
        setRows((prev) =>
          prev.map((r, j) =>
            j === i
              ? { status: "error", error: err instanceof Error ? err.message : String(err) }
              : r,
          ),
        );
      }
    }
    setRunning(false);
  }

  function exportReport() {
    downloadJSON("shoal-proof-run.json", {
      generatedAt: new Date().toISOString(),
      startedAt,
      transport: done[0]?.report?.transport ?? "unknown",
      config: DEFAULT_CONFIG,
      aggregate,
      runs: done.map((r) => r.report),
    });
  }

  return (
    <div className="relative mx-auto max-w-6xl px-4 pt-12 pb-16 sm:px-6">
      <p className="text-xs font-semibold tracking-[0.3em] text-cyan-300 uppercase">
        The proof run
      </p>
      <h2 className="font-display mt-3 text-4xl font-bold">Twelve hard questions. No cherry picking.</h2>
      <p className="mt-3 max-w-3xl text-[15px] leading-relaxed text-zinc-300">
        This harness runs the full Shoal pipeline, spawn to crown, on a fixed set of twelve hard
        questions across strategy, product, writing, negotiation, study and business. Every call is
        ledgered. The aggregate below is the evidence: how much thinking happened on the device, and
        how little of it needed the cloud.
      </p>

      <div className="mt-6 flex flex-wrap items-center gap-3">
        <button
          onClick={runAll}
          disabled={running}
          className={cn(
            "font-display rounded-full bg-gradient-to-r from-violet-500 via-fuchsia-500 to-cyan-400 px-6 py-3 text-sm font-bold text-white shadow-[0_10px_30px_rgba(168,85,247,0.4)] transition",
            running ? "cursor-not-allowed opacity-50" : "hover:brightness-110",
          )}
        >
          {running ? "Running the set…" : done.length ? "Run the set again" : "Run all twelve"}
        </button>
        {done.length > 0 && (
          <button
            onClick={exportReport}
            className="rounded-full border border-violet-300/40 bg-violet-400/10 px-5 py-2.5 text-sm font-semibold text-violet-100 transition hover:bg-violet-400/20"
          >
            Export evidence JSON
          </button>
        )}
        <span className="text-xs text-zinc-500">
          {done.length} of {PROOF_QUESTIONS.length} complete
        </span>
      </div>

      {done.length > 0 && (
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          className="mt-6 grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-8"
        >
          {[
            ["Questions", aggregate.questions],
            ["Spawned", aggregate.spawned],
            ["Bred", aggregate.bred],
            ["Total calls", aggregate.totalCalls],
            ["On device", aggregate.onDevice],
            ["Cloud ran", aggregate.cloud],
            ["Demo calls", aggregate.demo],
            ["Crown calls", aggregate.crown],
          ].map(([label, value]) => (
            <div key={label as string} className="rounded-xl border border-white/10 bg-black/30 px-2 py-2.5 text-center">
              <div className="font-mono text-lg font-semibold text-zinc-50">{value}</div>
              <div className="text-[10px] tracking-widest text-zinc-500 uppercase">{label}</div>
            </div>
          ))}
        </motion.div>
      )}

      <div className="mt-8 overflow-hidden rounded-2xl border border-white/10">
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="bg-white/[0.04] text-xs tracking-wide text-zinc-400 uppercase">
              <th className="px-4 py-3 font-medium">Question</th>
              <th className="hidden px-4 py-3 font-medium md:table-cell">Spawned</th>
              <th className="hidden px-4 py-3 font-medium md:table-cell">Calls by mode</th>
              <th className="hidden px-4 py-3 font-medium lg:table-cell">Duration</th>
              <th className="px-4 py-3 font-medium">Winner</th>
              <th className="px-4 py-3 font-medium">Status</th>
            </tr>
          </thead>
          <tbody>
            {PROOF_QUESTIONS.map((q, i) => {
              const row = rows[i];
              const r = row.report;
              return (
                <tr key={i} className="border-t border-white/5 align-top">
                  <td className="max-w-md px-4 py-3">
                    <span className="mb-1 inline-block rounded-full border border-white/10 px-2 py-px text-[10px] tracking-wide text-zinc-400 uppercase">
                      {q.category}
                    </span>
                    <p className="leading-snug text-zinc-200">{q.question}</p>
                  </td>
                  <td className="hidden px-4 py-3 font-mono text-zinc-300 md:table-cell">
                    {r ? r.totals.spawned + r.totals.bred : "…"}
                  </td>
                  <td className="hidden px-4 py-3 font-mono text-xs text-zinc-300 md:table-cell">
                    {r
                      ? `device ${r.totals.onDeviceCalls} · cloud ${r.totals.cloudCalls} · demo ${r.totals.demoCalls}`
                      : row.status === "running"
                        ? `${row.liveCalls ?? 0} calls so far`
                        : "…"}
                  </td>
                  <td className="hidden px-4 py-3 font-mono text-zinc-300 lg:table-cell">
                    {r ? `${(r.durationMs / 1000).toFixed(1)}s` : "…"}
                  </td>
                  <td className="max-w-48 px-4 py-3 text-zinc-200">{r ? r.winnerTitle : "…"}</td>
                  <td className="px-4 py-3">
                    <span
                      className={cn(
                        "rounded-full border px-2 py-0.5 text-[11px] font-semibold",
                        row.status === "done" && "border-emerald-300/40 bg-emerald-400/10 text-emerald-200",
                        row.status === "running" && "border-cyan-300/40 bg-cyan-400/10 text-cyan-200",
                        row.status === "error" && "border-red-300/40 bg-red-400/10 text-red-200",
                        row.status === "pending" && "border-white/10 text-zinc-500",
                      )}
                    >
                      {row.status}
                    </span>
                    {row.error && <p className="mt-1 max-w-40 text-[11px] text-red-300">{row.error}</p>}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

import { motion } from "motion/react";
import { TextGenerateEffect } from "../components/ui/text-generate-effect";
import { SparklesField, SpotlightCard } from "../components/bits";
import type { RunReport } from "../engine/types";
import { downloadJSON } from "../lib/download";

function StatBand({ report }: { report: RunReport }) {
  const t = report.totals;
  const stats: [string, string][] = [
    ["Spawned", String(t.spawned)],
    ["Bred", String(t.bred)],
    ["Culled", String(t.culled)],
    ["Total calls", String(t.totalCalls)],
    ["On device", String(t.onDeviceCalls)],
    ["In cloud", String(t.cloudCalls)],
    ["Demo calls", String(t.demoCalls)],
    ["Crown calls", String(t.crownCloudCalls)],
    ["Duration", `${(report.durationMs / 1000).toFixed(1)}s`],
  ];
  return (
    <div className="grid grid-cols-3 gap-2 sm:grid-cols-5 lg:grid-cols-9">
      {stats.map(([label, value]) => (
        <div key={label} className="rounded-xl border border-white/10 bg-black/30 px-2 py-2.5 text-center">
          <div className="font-mono text-lg font-semibold text-zinc-50">{value}</div>
          <div className="text-[10px] tracking-widest text-zinc-500 uppercase">{label}</div>
        </div>
      ))}
    </div>
  );
}

export function ResultView({
  report,
  onShowLedger,
  onNewRun,
  onProofRun,
}: {
  report: RunReport;
  onShowLedger: () => void;
  onNewRun: () => void;
  onProofRun: () => void;
}) {
  const winner = report.candidates.find((c) => c.id === report.winnerId);
  const paragraphs = report.deliverable.split(/\n\s*\n/).flatMap((p) => p.split("\n")).map((p) => p.trim()).filter(Boolean);
  const [headline, ...body] = paragraphs;

  return (
    <div className="relative mx-auto max-w-5xl px-4 pt-12 pb-16 sm:px-6">
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="aurora-blob left-[20%] top-10 h-72 w-72 bg-fuchsia-600/25" />
        <SparklesField count={30} />
      </div>

      <div className="relative">
        <p className="text-xs font-semibold tracking-[0.3em] text-fuchsia-300 uppercase">
          The crowned answer
        </p>
        <h2 className="font-display mt-3 text-4xl leading-tight font-bold sm:text-5xl">
          {report.winnerTitle}
        </h2>
        <p className="mt-2 text-sm text-zinc-400">
          Winner {report.winnerId} · through {report.winnerLineage.length} ancestors · transport {report.transport}
        </p>

        <div className="mt-6">
          <StatBand report={report} />
        </div>

        <SpotlightCard className="mt-6 p-6 sm:p-8" glow="rgba(232, 121, 249, 0.16)">
          <p className="text-[11px] font-bold tracking-widest text-fuchsia-200 uppercase">
            Why the cloud crowned it
          </p>
          <TextGenerateEffect words={report.whyItWon} className="mt-2 text-base leading-relaxed font-normal text-zinc-100" />
          {report.inherited.length > 0 && (
            <div className="mt-4 flex flex-wrap gap-1.5">
              {report.inherited.map((s) => (
                <span key={s} className="rounded-full border border-cyan-300/30 bg-cyan-400/10 px-2.5 py-1 text-[11px] text-cyan-100">
                  inherited · {s}
                </span>
              ))}
            </div>
          )}
          {winner && (
            <div className="mt-5 grid gap-3 text-sm sm:grid-cols-3">
              <div>
                <p className="text-[10px] tracking-widest text-zinc-500 uppercase">Angle</p>
                <p className="mt-1 leading-relaxed text-zinc-200">{winner.angle}</p>
              </div>
              <div>
                <p className="text-[10px] tracking-widest text-zinc-500 uppercase">Sketch</p>
                <p className="mt-1 leading-relaxed text-zinc-200">{winner.sketch}</p>
              </div>
              <div>
                <p className="text-[10px] tracking-widest text-zinc-500 uppercase">Promise</p>
                <p className="mt-1 leading-relaxed text-zinc-200">{winner.promise}</p>
              </div>
            </div>
          )}
        </SpotlightCard>

        <motion.article
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.2, duration: 0.6 }}
          className="mt-6 rounded-3xl border border-white/10 bg-[#0a0518]/90 p-6 sm:p-9"
        >
          <p className="text-[11px] font-bold tracking-widest text-cyan-200 uppercase">
            The deliverable, written by one cloud call
          </p>
          {headline && (
            <h3 className="font-display mt-3 text-2xl font-semibold">{headline}</h3>
          )}
          <div className="mt-3 space-y-4">
            {body.map((p, i) => (
              <motion.p
                key={i}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.3 + i * 0.08 }}
                className="text-[15px] leading-relaxed text-zinc-200"
              >
                {p}
              </motion.p>
            ))}
          </div>
        </motion.article>

        {report.winnerLineage.length > 0 && (
          <div className="mt-6 rounded-2xl border border-white/10 bg-black/30 p-5">
            <p className="text-[11px] font-bold tracking-widest text-zinc-400 uppercase">
              The winning lineage
            </p>
            <ol className="mt-3 space-y-1.5 text-sm text-zinc-300">
              {report.winnerLineage.map((line, i) => (
                <li key={i} className="flex gap-2">
                  <span className="font-mono text-xs text-violet-300">{String(i + 1).padStart(2, "0")}</span>
                  <span>{line}</span>
                </li>
              ))}
            </ol>
          </div>
        )}

        <div className="mt-8 flex flex-wrap gap-3">
          <button
            onClick={onShowLedger}
            className="rounded-full border border-violet-300/40 bg-violet-400/10 px-5 py-2.5 text-sm font-semibold text-violet-100 transition hover:bg-violet-400/20"
          >
            Read the full ledger
          </button>
          <button
            onClick={() => downloadJSON("shoal-run-report.json", report)}
            className="rounded-full border border-white/15 px-5 py-2.5 text-sm font-semibold text-zinc-100 transition hover:bg-white/10"
          >
            Export run JSON
          </button>
          <button
            onClick={onProofRun}
            className="rounded-full border border-white/15 px-5 py-2.5 text-sm font-semibold text-zinc-100 transition hover:bg-white/10"
          >
            Run the proof set
          </button>
          <button
            onClick={onNewRun}
            className="rounded-full bg-gradient-to-r from-violet-500 to-fuchsia-500 px-5 py-2.5 text-sm font-bold text-white transition hover:brightness-110"
          >
            Breed another answer
          </button>
        </div>
      </div>
    </div>
  );
}

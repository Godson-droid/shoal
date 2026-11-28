import type { RefObject } from "react";
import { motion } from "motion/react";
import type { Candidate } from "../engine/types";
import { cn } from "../lib/utils";

function scoreTone(total: number): string {
  if (total >= 75) return "bg-cyan-300";
  if (total >= 55) return "bg-violet-300";
  if (total >= 40) return "bg-indigo-300/70";
  return "bg-zinc-400/70";
}

export function CandidateNode({
  candidate,
  refObj,
  parentTitles,
}: {
  candidate: Candidate;
  refObj?: RefObject<HTMLDivElement | null>;
  parentTitles?: string[];
}) {
  const c = candidate;
  const culled = c.fate === "culled";
  const winner = c.fate === "winner";
  const finalist = c.fate === "finalist" || winner || c.fate === "runner_up";

  return (
    <motion.div
      ref={refObj}
      layout="position"
      initial={{ opacity: 0, scale: 0.82, y: 14 }}
      animate={{
        opacity: culled ? 0.38 : 1,
        scale: 1,
        y: culled ? 5 : 0,
        filter: culled ? "grayscale(0.9)" : "grayscale(0)",
      }}
      transition={{ type: "spring", stiffness: 260, damping: 24 }}
      className={cn(
        "relative rounded-xl border p-3 backdrop-blur-sm",
        winner
          ? "border-fuchsia-300/60 bg-fuchsia-400/10 shadow-[0_0_36px_rgba(232,121,249,0.25)]"
          : finalist
            ? "border-cyan-300/50 bg-cyan-400/[0.07]"
            : "border-white/10 bg-white/[0.04]",
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <p
          className={cn(
            "font-display text-[13px] leading-snug font-semibold",
            culled && "line-through decoration-red-300/70",
          )}
        >
          {c.title}
        </p>
        {winner && (
          <span className="shrink-0 rounded-full bg-fuchsia-400/25 px-2 py-0.5 text-[10px] font-bold tracking-wide text-fuchsia-100 uppercase">
            Crowned
          </span>
        )}
        {c.fate === "runner_up" && (
          <span className="shrink-0 rounded-full bg-cyan-400/20 px-2 py-0.5 text-[10px] font-bold tracking-wide text-cyan-100 uppercase">
            Finalist
          </span>
        )}
      </div>
      <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[10px] tracking-wide text-zinc-400 uppercase">
        <span className="rounded-full border border-white/10 px-1.5 py-px">{c.lens}</span>
        <span>{c.id}</span>
        {parentTitles && parentTitles.length > 0 && (
          <span className="normal-case">from {parentTitles.join(" × ")}</span>
        )}
      </div>
      <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-zinc-300">{c.angle}</p>
      {c.scores && (
        <div className="mt-2">
          <div className="flex items-center justify-between text-[10px] text-zinc-400">
            <span>
              fit {c.scores.fit} · new {c.scores.novelty} · feas {c.scores.feasibility} · imp {c.scores.impact}
            </span>
            <span className="font-mono text-xs font-semibold text-zinc-100">{c.scores.total}</span>
          </div>
          <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-white/10">
            <motion.div
              className={cn("h-full rounded-full", scoreTone(c.scores.total))}
              initial={{ width: 0 }}
              animate={{ width: `${c.scores.total}%` }}
              transition={{ duration: 0.7, ease: "easeOut" }}
            />
          </div>
        </div>
      )}
      {culled && (
        <p className="mt-1.5 text-[10px] font-semibold tracking-widest text-red-300/80 uppercase">
          Culled
        </p>
      )}
    </motion.div>
  );
}

import { useEffect, useMemo, useRef, useState, type RefObject } from "react";
import { AnimatePresence, motion } from "motion/react";
import { AnimatedBeam } from "../components/ui/animated-beam";
import { NumberTicker } from "../components/ui/number-ticker";
import { CandidateNode } from "../components/CandidateNode";
import type { Candidate, Stage } from "../engine/types";
import type { LiveRun } from "../state/live";
import { cn } from "../lib/utils";

const BANNER_STEPS = ["Spawn", "Score and Cull", "Breed", "Crown"] as const;

function bannerIndex(stage: Stage | undefined, done: boolean): number {
  if (done) return 4;
  switch (stage) {
    case "spawn":
      return 0;
    case "score":
      return 1;
    case "breed":
      return 2;
    case "crown_judge":
    case "crown_write":
      return 3;
    default:
      return 0;
  }
}

const GEN_TITLES = ["Generation One", "Generation Two", "Generation Three"];

function Stat({ label, value, tone }: { label: string; value: number; tone?: string }) {
  return (
    <div className="rounded-xl border border-white/10 bg-black/30 px-3 py-2 text-center">
      <div className={cn("font-mono text-xl font-semibold", tone ?? "text-zinc-50")}>
        <NumberTicker value={value} />
      </div>
      <div className="text-[10px] tracking-widest text-zinc-500 uppercase">{label}</div>
    </div>
  );
}

export function EvolutionView({ live }: { live: LiveRun }) {
  const containerRef = useRef<HTMLDivElement>(null);
  const nodeRefs = useRef(new Map<string, RefObject<HTMLDivElement | null>>());
  const [elapsed, setElapsed] = useState(0);
  const [beamTick, setBeamTick] = useState(0);

  const refFor = (id: string): RefObject<HTMLDivElement | null> => {
    let r = nodeRefs.current.get(id);
    if (!r) {
      r = { current: null };
      nodeRefs.current.set(id, r);
    }
    return r;
  };

  useEffect(() => {
    if (!live.startedAt) return;
    if (live.status !== "running") {
      setElapsed(live.endedAt ? Math.round((live.endedAt - live.startedAt) / 1000) : 0);
      return;
    }
    const t = setInterval(
      () => setElapsed(Math.round((Date.now() - live.startedAt!) / 1000)),
      500,
    );
    return () => clearInterval(t);
  }, [live.startedAt, live.status, live.endedAt]);

  // Recalculate beam geometry whenever the population changes shape.
  useEffect(() => {
    setBeamTick((t) => t + 1);
    const t = setTimeout(() => setBeamTick((x) => x + 1), 650);
    return () => clearTimeout(t);
  }, [live.candidates.length, live.ledger.length]);

  const byGen = useMemo(() => {
    const map = new Map<number, Candidate[]>();
    for (const c of live.candidates) {
      const arr = map.get(c.generation) ?? [];
      arr.push(c);
      map.set(c.generation, arr);
    }
    return map;
  }, [live.candidates]);

  const titleOf = (id: string) =>
    live.candidates.find((c) => c.id === id)?.title ?? id;

  const totals = useMemo(() => {
    const spawned = live.candidates.filter((c) => c.generation === 0).length;
    const culled = live.candidates.filter((c) => c.fate === "culled").length;
    const alive = live.candidates.length - culled;
    const onDevice = live.ledger.filter((e) => e.actualMode === "on_device").length;
    const cloud = live.ledger.filter((e) => e.actualMode === "cloud").length;
    const crown = live.ledger.filter((e) => e.requestedMode === "cloud").length;
    return { spawned, culled, alive, onDevice, cloud, crown, calls: live.ledger.length };
  }, [live.candidates, live.ledger]);

  const step = bannerIndex(live.stage, live.status === "done");
  const generations = [0, 1, 2].filter((g) => (byGen.get(g)?.length ?? 0) > 0);

  return (
    <div className="relative mx-auto max-w-[1600px] px-4 pt-10 pb-16 sm:px-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="max-w-2xl">
          <p className="text-xs font-semibold tracking-[0.3em] text-cyan-300 uppercase">
            {live.status === "running" ? "Evolution in progress" : live.status === "done" ? "Evolution complete" : "Evolution halted"}
          </p>
          <h2 className="font-display mt-2 text-2xl leading-snug font-semibold sm:text-3xl">
            {live.input?.question}
          </h2>
          <p className="mt-1 text-sm text-zinc-400">The bar: {live.input?.goal}</p>
        </div>
        <div className="font-mono text-sm text-zinc-400">
          elapsed <span className="text-zinc-100">{elapsed}s</span>
        </div>
      </div>

      <div className="mt-6 flex items-center gap-2">
        {BANNER_STEPS.map((label, i) => (
          <div key={label} className="flex flex-1 items-center gap-2">
            <div
              className={cn(
                "flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-semibold whitespace-nowrap transition-all duration-500",
                i < step
                  ? "border-emerald-300/40 bg-emerald-400/10 text-emerald-200"
                  : i === step
                    ? "border-fuchsia-300/50 bg-fuchsia-400/15 text-fuchsia-100 shadow-[0_0_24px_rgba(232,121,249,0.25)]"
                    : "border-white/10 bg-white/[0.03] text-zinc-500",
              )}
            >
              <span
                className={cn(
                  "h-1.5 w-1.5 rounded-full",
                  i < step ? "bg-emerald-300" : i === step ? "pulse-ring bg-fuchsia-300" : "bg-zinc-600",
                )}
              />
              {label}
            </div>
            {i < BANNER_STEPS.length - 1 && (
              <div className="h-px flex-1 bg-gradient-to-r from-white/25 to-white/5" />
            )}
          </div>
        ))}
      </div>

      <div className="mt-5 grid grid-cols-4 gap-2 sm:grid-cols-8">
        <Stat label="Spawned" value={totals.spawned} />
        <Stat label="Alive" value={totals.alive} tone="text-cyan-200" />
        <Stat label="Culled" value={totals.culled} tone="text-red-300" />
        <Stat label="Calls" value={totals.calls} />
        <Stat label="On device" value={totals.onDevice} tone="text-cyan-200" />
        <Stat label="Cloud ran" value={totals.cloud} tone="text-fuchsia-200" />
        <Stat label="Crown spent" value={totals.crown} tone="text-fuchsia-200" />
        <Stat label="Ledger" value={live.ledger.length} />
      </div>

      {live.error && (
        <div className="mt-5 rounded-xl border border-red-300/30 bg-red-400/10 px-4 py-3 text-sm text-red-200">
          The run stopped early: {live.error} The ledger above keeps every call that did land.
        </div>
      )}

      <div className="mt-6 grid gap-6 xl:grid-cols-[1fr_280px]">
        <div ref={containerRef} className="relative">
          <div className={cn("grid gap-5", generations.length > 1 ? "md:grid-cols-2 xl:grid-cols-3" : "grid-cols-1 max-w-xl")}>
            {generations.map((g) => (
              <div key={g} className="relative">
                <div className="mb-3 flex items-baseline justify-between">
                  <h3 className="font-display text-sm font-semibold tracking-wide text-zinc-200 uppercase">
                    {GEN_TITLES[g]}
                  </h3>
                  <span className="text-[11px] text-zinc-500">
                    {g === 0 ? "spawned through lenses" : "bred from survivors"}
                  </span>
                </div>
                <div className="space-y-2.5">
                  <AnimatePresence initial={false}>
                    {(byGen.get(g) ?? []).map((c) => (
                      <CandidateNode
                        key={c.id}
                        candidate={c}
                        refObj={refFor(c.id)}
                        parentTitles={
                          c.parentIds.length
                            ? c.parentIds.map((pid) => titleOf(pid))
                            : undefined
                        }
                      />
                    ))}
                  </AnimatePresence>
                </div>
              </div>
            ))}
          </div>

          {beamTick >= 0 &&
            live.candidates
              .filter((c) => c.parentIds.length > 0)
              .flatMap((child) =>
                child.parentIds.map((pid) => (
                  <AnimatedBeam
                    key={`${pid}->${child.id}->${beamTick}`}
                    containerRef={containerRef}
                    fromRef={refFor(pid)}
                    toRef={refFor(child.id)}
                    className="max-lg:hidden"
                    curvature={0.25}
                    duration={3.2}
                    pathColor="#8b5cf6"
                    pathOpacity={0.14}
                    pathWidth={1.6}
                    gradientStartColor="#22d3ee"
                    gradientStopColor="#e879f9"
                  />
                )),
              )}
        </div>

        <aside className="xl:sticky xl:top-24 xl:h-fit">
          <h3 className="font-display text-sm font-semibold tracking-wide text-zinc-200 uppercase">
            The cull feed
          </h3>
          <p className="mt-1 text-xs text-zinc-500">
            Every candidate that fell, in the order it fell.
          </p>
          <div className="scrollbar-thin mt-3 max-h-[560px] space-y-2 overflow-y-auto pr-1">
            <AnimatePresence initial={false}>
              {live.cullFeed.map((item) => (
                <motion.div
                  key={item.id}
                  initial={{ opacity: 0, x: 24 }}
                  animate={{ opacity: 1, x: 0 }}
                  className="rounded-lg border border-red-300/15 bg-red-400/[0.05] px-3 py-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className="truncate text-xs font-medium text-zinc-300 line-through decoration-red-300/60">
                      {item.title}
                    </p>
                    <span className="font-mono text-xs text-red-200">{item.total}</span>
                  </div>
                  <p className="text-[10px] tracking-wide text-zinc-500 uppercase">
                    generation {item.generation + 1} · {item.id}
                  </p>
                </motion.div>
              ))}
            </AnimatePresence>
            {live.cullFeed.length === 0 && (
              <p className="text-xs text-zinc-600">No casualties yet. The first cull is coming.</p>
            )}
          </div>

          {live.crown && (
            <motion.div
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              className="mt-5 rounded-xl border border-fuchsia-300/40 bg-fuchsia-400/10 p-4"
            >
              <p className="text-[10px] font-bold tracking-widest text-fuchsia-200 uppercase">
                Crowned by the cloud
              </p>
              <p className="font-display mt-1 text-base font-semibold">{titleOf(live.crown.winnerId)}</p>
              <p className="mt-1 text-xs leading-relaxed text-zinc-300">{live.crown.why}</p>
            </motion.div>
          )}
        </aside>
      </div>
    </div>
  );
}

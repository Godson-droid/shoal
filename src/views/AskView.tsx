import { useState } from "react";
import { motion } from "motion/react";
import { BackgroundBeams } from "../components/ui/background-beams";
import { Spotlight } from "../components/ui/spotlight";
import { SparklesField, SpotlightCard } from "../components/bits";
import { configForPopulation } from "../engine/types";
import type { DeviceProbe } from "../transport/types";
import { cn } from "../lib/utils";

const EXAMPLES = [
  {
    label: "The studio",
    question: "A small software studio keeps winning work but losing money on every project. What is broken and how do they fix it?",
    goal: "A diagnosis that separates pricing, scoping and delivery causes, with fixes ordered by cash impact.",
  },
  {
    label: "The bank",
    question: "A regional bank is losing young customers to fintech apps. What should it do in the next twelve months?",
    goal: "A plan a board could approve: specific, sequenced, honest about what to stop doing, measurable within two quarters.",
  },
  {
    label: "The novel",
    question: "Write the opening of a novel about a lighthouse keeper who receives a letter from herself, dated fifty years in the future.",
    goal: "An opening that hooks within three paragraphs, establishes voice and mystery, and avoids every cliché of the genre.",
  },
];

const STEPS = [
  {
    title: "Spawn",
    body: "The model on your device invents a whole population of candidate approaches, each forced through a different lens so the ideas genuinely differ.",
  },
  {
    title: "Cull",
    body: "Every candidate is scored against your goal on fit, novelty, feasibility and impact. The weak die in public. Only the strongest lines survive.",
  },
  {
    title: "Breed",
    body: "Survivors are crossed with each other and given a deliberate twist, generation after generation, so strengths combine instead of competing.",
  },
  {
    title: "Crown",
    body: "The finalists alone earn the cloud. One deep Gemini call judges them and writes the finished answer, expanding the winner and naming what it inherited.",
  },
];

export function AskView({
  transportKind,
  setTransportKind,
  probe,
  probing,
  onProbe,
  preparing,
  deviceProgress,
  firebaseError,
  onRun,
}: {
  transportKind: "firebase" | "fake";
  setTransportKind: (k: "firebase" | "fake") => void;
  probe: DeviceProbe | null;
  probing: boolean;
  onProbe: () => void;
  preparing: boolean;
  deviceProgress: number | null;
  firebaseError: string | null;
  onRun: (question: string, goal: string, population: number) => void;
}) {
  const [question, setQuestion] = useState(EXAMPLES[0].question);
  const [goal, setGoal] = useState(EXAMPLES[0].goal);
  const [population, setPopulation] = useState(24);
  const config = configForPopulation(population);
  const canRun = question.trim().length > 8 && goal.trim().length > 8 && !preparing;

  return (
    <div className="relative">
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        <Spotlight className="-top-40 left-0 md:-top-20 md:left-60" fill="#7c3aed" />
        <div className="aurora-blob left-[8%] top-24 h-72 w-72 bg-violet-600/40" />
        <div className="aurora-blob right-[6%] top-64 h-80 w-80 bg-cyan-500/25" style={{ animationDelay: "-6s" }} />
        <SparklesField count={36} />
      </div>

      <div className="relative mx-auto max-w-7xl px-4 pt-14 pb-10 sm:px-6">
        <motion.div
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.7, ease: "easeOut" }}
          className="max-w-3xl"
        >
          <p className="text-xs font-semibold tracking-[0.3em] text-cyan-300 uppercase">
            An evolutionary inference engine
          </p>
          <h1 className="font-display mt-4 text-5xl leading-[1.04] font-bold sm:text-6xl">
            Do not ask for an answer.
            <span className="block bg-gradient-to-r from-cyan-300 via-violet-300 to-fuchsia-300 bg-clip-text text-transparent">
              Breed one.
            </span>
          </h1>
          <p className="mt-5 max-w-2xl text-base leading-relaxed text-zinc-300">
            A single prompt gets a single guess. Shoal grows a population of answers on your own
            device, lets them compete, cross and mutate across generations, and spends its one
            deep cloud call only on the lineage that earned it.
          </p>
        </motion.div>

        <div className="mt-12 grid gap-8 lg:grid-cols-[1fr_1.15fr]">
          <div className="space-y-4">
            {STEPS.map((s, i) => (
              <motion.div
                key={s.title}
                initial={{ opacity: 0, x: -16 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: 0.15 + i * 0.1, duration: 0.5 }}
              >
                <SpotlightCard className="p-5">
                  <div className="flex items-baseline gap-3">
                    <span className="font-mono text-sm text-cyan-300">0{i + 1}</span>
                    <h3 className="font-display text-lg font-semibold">{s.title}</h3>
                  </div>
                  <p className="mt-1.5 text-sm leading-relaxed text-zinc-300">{s.body}</p>
                </SpotlightCard>
              </motion.div>
            ))}

            <div className="rounded-2xl border border-white/10 bg-black/30 p-5">
              <h3 className="font-display text-sm font-semibold tracking-wide text-zinc-200 uppercase">
                Engine room
              </h3>
              <dl className="mt-3 space-y-2.5 text-sm">
                <div className="flex items-center justify-between gap-3">
                  <dt className="text-zinc-400">Firebase project</dt>
                  <dd className="font-mono text-xs text-zinc-200">shoal-5997d · connected by config</dd>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <dt className="text-zinc-400">App Check</dt>
                  <dd className="text-xs text-zinc-200">Fraud Defense · registered · enforced for AI Logic</dd>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <dt className="text-zinc-400">Inference route</dt>
                  <dd className="text-xs text-zinc-200">Firebase AI Logic · hybrid, prefer on device</dd>
                </div>
                <div className="flex items-start justify-between gap-3">
                  <dt className="pt-0.5 text-zinc-400">On device model</dt>
                  <dd className="text-right text-xs text-zinc-200">
                    {probe ? (
                      <>
                        <span className="font-semibold text-cyan-200 capitalize">{probe.status}</span>
                        <span className="mt-0.5 block max-w-56 text-zinc-400">{probe.detail}</span>
                      </>
                    ) : (
                      "Not probed yet in this browser"
                    )}
                  </dd>
                </div>
              </dl>
              <button
                onClick={onProbe}
                disabled={probing}
                className="mt-4 rounded-full border border-cyan-300/40 bg-cyan-400/10 px-4 py-2 text-xs font-semibold text-cyan-100 transition hover:bg-cyan-400/20 disabled:opacity-50"
              >
                {probing ? "Probing this browser…" : "Probe this browser for Gemini Nano"}
              </button>
              {firebaseError && (
                <p className="mt-3 rounded-lg border border-red-300/30 bg-red-400/10 px-3 py-2 text-xs text-red-200">
                  {firebaseError}
                </p>
              )}
            </div>
          </div>

          <motion.div
            initial={{ opacity: 0, y: 22 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.25, duration: 0.6 }}
            className="relative"
          >
            <div className="relative overflow-hidden rounded-3xl border border-white/10 bg-[#0a0518]/90 shadow-[0_30px_80px_rgba(76,29,149,0.35)]">
              <BackgroundBeams className="opacity-40" />
              <div className="relative p-6 sm:p-8">
                <label className="font-display text-sm font-semibold tracking-wide text-zinc-200 uppercase">
                  The hard question
                </label>
                <textarea
                  value={question}
                  onChange={(e) => setQuestion(e.target.value)}
                  rows={3}
                  className="mt-2 w-full resize-none rounded-xl border border-white/10 bg-black/40 px-4 py-3 text-[15px] leading-relaxed text-zinc-50 outline-none placeholder:text-zinc-500 focus:border-violet-300/60 focus:ring-2 focus:ring-violet-400/30"
                  placeholder="Ask something where the first answer is usually wrong…"
                />
                <div className="mt-3 flex flex-wrap gap-2">
                  {EXAMPLES.map((ex) => (
                    <button
                      key={ex.label}
                      onClick={() => {
                        setQuestion(ex.question);
                        setGoal(ex.goal);
                      }}
                      className="rounded-full border border-white/15 bg-white/5 px-3 py-1 text-xs text-zinc-300 transition hover:border-violet-300/50 hover:text-white"
                    >
                      {ex.label}
                    </button>
                  ))}
                </div>

                <label className="font-display mt-6 block text-sm font-semibold tracking-wide text-zinc-200 uppercase">
                  What a great answer must achieve
                </label>
                <textarea
                  value={goal}
                  onChange={(e) => setGoal(e.target.value)}
                  rows={2}
                  className="mt-2 w-full resize-none rounded-xl border border-white/10 bg-black/40 px-4 py-3 text-[15px] leading-relaxed text-zinc-50 outline-none placeholder:text-zinc-500 focus:border-violet-300/60 focus:ring-2 focus:ring-violet-400/30"
                  placeholder="The bar every candidate will be scored against…"
                />

                <div className="mt-6">
                  <div className="flex items-center justify-between text-sm">
                    <span className="font-display font-semibold tracking-wide text-zinc-200 uppercase">
                      Starting population
                    </span>
                    <span className="font-mono text-cyan-200">{population} candidates</span>
                  </div>
                  <input
                    type="range"
                    min={12}
                    max={32}
                    step={4}
                    value={population}
                    onChange={(e) => setPopulation(Number(e.target.value))}
                    className="mt-2 w-full accent-violet-400"
                  />
                  <div className="mt-2 flex flex-wrap gap-1.5 text-[11px] text-zinc-400">
                    <span className="rounded-full border border-white/10 px-2 py-0.5">spawn {config.population}</span>
                    <span className="rounded-full border border-white/10 px-2 py-0.5">cull to {config.survivors[0]}</span>
                    <span className="rounded-full border border-white/10 px-2 py-0.5">breed and cull to {config.survivors[1]}</span>
                    <span className="rounded-full border border-white/10 px-2 py-0.5">breed to {config.finalists} finalists</span>
                    <span className="rounded-full border border-fuchsia-300/30 px-2 py-0.5 text-fuchsia-200">at most 2 cloud calls</span>
                  </div>
                </div>

                <div className="mt-6 flex items-center justify-between gap-3">
                  <div className="flex rounded-full border border-white/10 bg-black/40 p-1 text-xs font-semibold">
                    <button
                      onClick={() => setTransportKind("firebase")}
                      className={cn(
                        "rounded-full px-3.5 py-1.5 transition",
                        transportKind === "firebase"
                          ? "bg-emerald-400/20 text-emerald-100"
                          : "text-zinc-400 hover:text-zinc-100",
                      )}
                    >
                      Live
                    </button>
                    <button
                      onClick={() => setTransportKind("fake")}
                      className={cn(
                        "rounded-full px-3.5 py-1.5 transition",
                        transportKind === "fake"
                          ? "bg-amber-400/20 text-amber-100"
                          : "text-zinc-400 hover:text-zinc-100",
                      )}
                    >
                      Demo
                    </button>
                  </div>
                  <p className="hidden text-right text-[11px] leading-snug text-zinc-500 sm:block">
                    {transportKind === "firebase"
                      ? "Real calls through Firebase AI Logic."
                      : "Offline scripted material. Always labelled."}
                  </p>
                </div>

                <button
                  onClick={() => canRun && onRun(question.trim(), goal.trim(), population)}
                  disabled={!canRun}
                  className={cn(
                    "font-display mt-6 w-full rounded-2xl bg-gradient-to-r from-violet-500 via-fuchsia-500 to-cyan-400 py-4 text-lg font-bold text-white shadow-[0_12px_40px_rgba(168,85,247,0.45)] transition",
                    canRun ? "hover:brightness-110 active:scale-[0.99]" : "cursor-not-allowed opacity-50",
                  )}
                >
                  {preparing
                    ? deviceProgress !== null
                      ? `Warming the on device model… ${Math.round(deviceProgress * 100)}%`
                      : "Warming the on device model…"
                    : "Release the Shoal"}
                </button>
                <p className="mt-3 text-center text-xs text-zinc-500">
                  Watch the population bloom, compete and fall. Only the winning lineage reaches the cloud.
                </p>
              </div>
            </div>
          </motion.div>
        </div>
      </div>
    </div>
  );
}

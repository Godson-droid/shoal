import { useCallback, useRef, useState } from "react";
import { DemoBadge, LiveBadge } from "./components/bits";
import { LedgerDrawer } from "./components/LedgerDrawer";
import { runEvolution } from "./engine/engine";
import { configForPopulation, type EngineEvent } from "./engine/types";
import { emptyLiveRun, type LiveRun } from "./state/live";
import { FakeTransport } from "./transport/FakeTransport";
import { FirebaseTransport } from "./transport/FirebaseTransport";
import type { DeviceProbe, ModelTransport } from "./transport/types";
import { AskView } from "./views/AskView";
import { EvolutionView } from "./views/EvolutionView";
import { ProofView } from "./views/ProofView";
import { ResultView } from "./views/ResultView";
import { cn } from "./lib/utils";

type View = "ask" | "evolution" | "result" | "proof";

function LogoMark() {
  return (
    <svg viewBox="0 0 64 64" className="h-9 w-9" aria-hidden>
      <rect width="64" height="64" rx="14" fill="#0b0618" />
      <circle cx="18" cy="40" r="5" fill="#22d3ee" />
      <circle cx="30" cy="26" r="4" fill="#818cf8" />
      <circle cx="42" cy="38" r="4.5" fill="#a78bfa" />
      <circle cx="47" cy="22" r="3.4" fill="#f0abfc" />
      <path d="M18 40 L30 26 L42 38 L47 22" stroke="#e879f9" strokeWidth="2.4" fill="none" strokeLinecap="round" strokeLinejoin="round" opacity="0.9" />
    </svg>
  );
}

export default function App() {
  const [view, setView] = useState<View>("ask");
  const [transportKind, setTransportKind] = useState<"firebase" | "fake">("firebase");
  const [probe, setProbe] = useState<DeviceProbe | null>(null);
  const [probing, setProbing] = useState(false);
  const [preparing, setPreparing] = useState(false);
  const [deviceProgress, setDeviceProgress] = useState<number | null>(null);
  const [firebaseError, setFirebaseError] = useState<string | null>(null);
  const [ledgerOpen, setLedgerOpen] = useState(false);
  const [live, setLive] = useState<LiveRun>(emptyLiveRun());

  const firebaseRef = useRef<FirebaseTransport | null>(null);
  const fakeRef = useRef<FakeTransport | null>(null);
  const liveRef = useRef<LiveRun>(emptyLiveRun());

  const getTransport = useCallback((): ModelTransport => {
    if (transportKind === "fake") {
      if (!fakeRef.current) fakeRef.current = new FakeTransport({ delayMs: 90 });
      return fakeRef.current;
    }
    if (!firebaseRef.current) {
      try {
        firebaseRef.current = new FirebaseTransport();
        setFirebaseError(null);
      } catch (err) {
        setFirebaseError(
          "Firebase could not initialise in this browser, so the live transport is unavailable here. Demo Mode still works and is always labelled. " +
            (err instanceof Error ? err.message : ""),
        );
        if (!fakeRef.current) fakeRef.current = new FakeTransport({ delayMs: 90 });
        return fakeRef.current;
      }
    }
    return firebaseRef.current;
  }, [transportKind]);

  const prepareTransport = useCallback(async () => {
    const transport = getTransport();
    if (transport.kind === "firebase") {
      setPreparing(true);
      setDeviceProgress(null);
      try {
        await transport.prepareDevice((p) => setDeviceProgress(p));
      } finally {
        setPreparing(false);
        setDeviceProgress(null);
      }
    }
  }, [getTransport]);

  async function handleProbe() {
    setProbing(true);
    try {
      const transport = getTransport();
      setProbe(await transport.probeDevice());
    } finally {
      setProbing(false);
    }
  }

  function fold(ev: EngineEvent) {
    const d = liveRef.current;
    switch (ev.type) {
      case "stage":
        d.stage = ev.stage;
        break;
      case "candidate_spawned":
      case "candidate_bred":
        d.candidates = [...d.candidates, { ...ev.candidate }];
        break;
      case "scored": {
        const byId = new Map(ev.candidates.map((c) => [c.id, c]));
        d.candidates = d.candidates.map((c) => (byId.has(c.id) ? { ...byId.get(c.id)! } : c));
        break;
      }
      case "culled": {
        const culledSet = new Set(ev.culledIds);
        d.candidates = d.candidates.map((c) =>
          culledSet.has(c.id) ? { ...c, fate: "culled" } : c,
        );
        const items = ev.culledIds.map((id) => {
          const c = d.candidates.find((x) => x.id === id);
          return {
            id,
            title: c?.title ?? id,
            total: c?.scores?.total ?? 0,
            generation: ev.generation,
          };
        });
        d.cullFeed = [...items.reverse(), ...d.cullFeed];
        break;
      }
      case "ledger":
        d.ledger = [...d.ledger, ev.entry];
        break;
      case "crown": {
        d.crown = { winnerId: ev.winnerId, why: ev.why, inherited: ev.inherited };
        d.candidates = d.candidates.map((c) =>
          c.id === ev.winnerId
            ? { ...c, fate: "winner" }
            : c.id === ev.runnerUpId
              ? { ...c, fate: "runner_up" }
              : c,
        );
        break;
      }
      case "deliverable":
        d.deliverable = ev.text;
        break;
      case "run_completed":
        d.report = ev.report;
        d.status = "done";
        d.endedAt = Date.now();
        break;
      case "error":
        d.error = ev.message;
        d.status = "error";
        d.endedAt = Date.now();
        break;
      default:
        break;
    }
    setLive({ ...d });
  }

  async function handleRun(question: string, goal: string, population: number) {
    const transport = getTransport();
    await prepareTransport();
    const fresh = emptyLiveRun();
    fresh.status = "running";
    fresh.input = { question, goal };
    fresh.config = configForPopulation(population);
    fresh.startedAt = Date.now();
    liveRef.current = fresh;
    setLive({ ...fresh });
    setView("evolution");
    for await (const ev of runEvolution(transport, fresh.input, fresh.config)) {
      fold(ev);
    }
    if (liveRef.current.status === "done") {
      setView("result");
    }
  }

  const navItem = (target: View, label: string, disabled = false) => (
    <button
      key={target}
      disabled={disabled}
      onClick={() => setView(target)}
      className={cn(
        "rounded-full px-3.5 py-1.5 text-sm font-medium transition",
        view === target
          ? "bg-white/10 text-white"
          : "text-zinc-400 hover:text-zinc-100",
        disabled && "cursor-not-allowed opacity-40 hover:text-zinc-400",
      )}
    >
      {label}
    </button>
  );

  return (
    <div className="min-h-screen bg-[#040110] font-[Inter] text-zinc-50 antialiased">
      <header className="sticky top-0 z-30 border-b border-white/[0.06] bg-[#040110]/80 backdrop-blur-xl">
        <div className="mx-auto flex max-w-[1600px] flex-wrap items-center gap-3 px-4 py-3 sm:px-6">
          <button onClick={() => setView("ask")} className="flex items-center gap-2.5">
            <LogoMark />
            <span className="text-left leading-none">
              <span className="font-display block text-xl font-bold tracking-tight">Shoal</span>
              <span className="text-[10px] tracking-[0.22em] text-zinc-500 uppercase">
                Answers, bred not guessed
              </span>
            </span>
          </button>
          <nav className="ml-auto flex items-center gap-1">
            {navItem("ask", "Ask")}
            {navItem("evolution", "Evolution", live.status === "idle")}
            {navItem("result", "Result", !live.report)}
            {navItem("proof", "Proof Run")}
          </nav>
          <div className="flex items-center gap-2">
            {transportKind === "fake" ? <DemoBadge /> : <LiveBadge />}
            <button
              onClick={() => setLedgerOpen(true)}
              className="rounded-full border border-white/15 px-3.5 py-1.5 text-sm font-medium text-zinc-200 transition hover:bg-white/10"
            >
              Ledger{live.ledger.length > 0 ? ` · ${live.ledger.length}` : ""}
            </button>
          </div>
        </div>
      </header>

      <main>
        {view === "ask" && (
          <AskView
            transportKind={transportKind}
            setTransportKind={setTransportKind}
            probe={probe}
            probing={probing}
            onProbe={handleProbe}
            preparing={preparing}
            deviceProgress={deviceProgress}
            firebaseError={firebaseError}
            onRun={handleRun}
          />
        )}
        {view === "evolution" && <EvolutionView live={live} />}
        {view === "result" &&
          (live.report ? (
            <ResultView
              report={live.report}
              onShowLedger={() => setLedgerOpen(true)}
              onNewRun={() => setView("ask")}
              onProofRun={() => setView("proof")}
            />
          ) : (
            <div className="mx-auto max-w-2xl px-4 py-24 text-center text-zinc-400">
              No finished run yet. Breed an answer first, then read its crown here.
            </div>
          ))}
        {view === "proof" && (
          <ProofView getTransport={getTransport} prepareTransport={prepareTransport} />
        )}
      </main>

      <footer className="border-t border-white/[0.06] py-8">
        <p className="mx-auto max-w-4xl px-4 text-center text-xs leading-relaxed text-zinc-500">
          Every inference call in Shoal runs through Firebase AI Logic: on this device where Chrome
          allows it, in the cloud where depth is needed, and nowhere else. The ledger records where
          each call actually ran, including the calls that fell back.
        </p>
      </footer>

      <LedgerDrawer
        open={ledgerOpen}
        onClose={() => setLedgerOpen(false)}
        entries={live.ledger}
        exportName="shoal-ledger.json"
      />
    </div>
  );
}

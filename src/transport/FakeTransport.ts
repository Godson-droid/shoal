import type {
  DeviceProbe,
  GenerateRequest,
  GenerateResult,
  ModelTransport,
} from "./types";

/**
 * Deterministic offline transport. It never touches a network or a model:
 * it composes plausible evolution material from word banks, seeded by a
 * hash of the prompt, so the same prompt always yields the same reply.
 * The UI labels every run served by this transport as Demo Mode, and the
 * ledger records its calls with actual mode "demo".
 */

function hashString(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

function pick<T>(arr: readonly T[], seed: number): T {
  const len = arr.length;
  return arr[((seed % len) + len) % len];
}

const TITLE_NOUNS = [
  "Lighthouse", "Undertow", "Keystone", "Backchannel", "Fulcrum", "Relay",
  "Ember", "Tidepool", "Counterweight", "Lantern", "Switchback", "Anvil",
  "Greenhouse", "Drawbridge", "Compass", "Workshop", "Estuary", "Bastion",
  "Hearth", "Causeway", "Vantage", "Kiln", "Meridian", "Haven",
];
const TITLE_FORMS = [
  (n: string) => `The ${n} Play`,
  (n: string) => `${n} First`,
  (n: string) => `The ${n} Gambit`,
  (n: string) => `Run the ${n}`,
  (n: string) => `${n} Economics`,
  (n: string) => `The Quiet ${n}`,
];
const LEVERS = [
  "a single trusted introducer in every target account",
  "a public scoreboard that makes progress visible weekly",
  "a starter version that costs nothing to try for one week",
  "a ritual review every Friday that kills weak work early",
  "a small founding group who co design the offer and preach it",
  "one measurable promise, tracked in the open",
  "a swap: give the missing resource away, take distribution in return",
  "a deadline with a public consequence attached",
  "a library of proof borrowed from adjacent successes",
  "a pricing shape that makes the first step feel free",
];
const AUDIENCES = [
  "the overlooked middle of the market",
  "the people who tried and quietly gave up",
  "the busiest decision makers, reached in their dead time",
  "the community elders whose word carries the room",
  "the second wave, who wait for proof before moving",
  "the operators on the ground, not the people in the brochure",
];
const RISKS = [
  "early enthusiasm fading once the novelty wears off",
  "the strongest partner losing interest mid stream",
  "copycats arriving before the moat is dug",
  "the plan depending on one heroic individual",
];

function between(text: string, start: string, end?: string): string {
  const i = text.indexOf(start);
  if (i < 0) return "";
  const rest = text.slice(i + start.length);
  if (!end) return rest.split("\n")[0].trim();
  const j = rest.indexOf(end);
  return (j < 0 ? rest : rest.slice(0, j)).trim();
}

function spawnReply(prompt: string): string {
  const slot = between(prompt, "Candidate slot:");
  const lens = between(prompt, "Your assigned lens:", ".");
  const seed = hashString(prompt);
  const noun = pick(TITLE_NOUNS, seed);
  const title = pick(TITLE_FORMS, seed >>> 3)(noun);
  const lever = pick(LEVERS, seed >>> 5);
  const audience = pick(AUDIENCES, seed >>> 7);
  const obj = {
    title,
    angle: `Through the ${lens.toLowerCase()} lens: aim squarely at ${audience} and let ${lever} do the heavy lifting.`,
    sketch: `Open with ${lever}. Build the first working version in days, not months, and put it in front of ${audience} while it is still rough. Measure one number weekly and cut anything that does not move it. Scale only the parts that demonstrably pull their weight.`,
    promise: `A credible path to the goal that starts paying back inside the first month.`,
  };
  return JSON.stringify(obj);
}

function scoreReply(prompt: string): string {
  const ids = [...prompt.matchAll(/ID (g\d+-\d+)/g)].map((m) => m[1]);
  const scores = ids.map((id) => {
    const h = hashString(id + "::" + prompt.length);
    const dim = (salt: number) => 30 + ((h >>> salt) % 65);
    return {
      id,
      fit: dim(0),
      novelty: dim(4),
      feasibility: dim(8),
      impact: dim(12),
    };
  });
  return JSON.stringify({ scores });
}

function breedReply(prompt: string): string {
  const titleA = between(prompt, "Parent one (", "·").split("·").pop()?.trim() ?? "";
  const lineA = prompt.split("\n").find((l) => l.includes("Parent one")) ?? "";
  const lineB = prompt.split("\n").find((l) => l.includes("Parent two")) ?? "";
  const nameA = (lineA.split("·")[1] ?? "the first parent").trim();
  const nameB = (lineB.split("·")[1] ?? "the second parent").trim();
  void titleA;
  const seed = hashString(prompt);
  const noun = pick(TITLE_NOUNS, seed >>> 2);
  const obj = {
    title: `${nameA.split(" ").pop()} meets ${noun}`,
    angle: `Fuses the engine of ${nameA} with the reach of ${nameB}, then sharpens both with a deliberate twist.`,
    sketch: `Take the strongest mechanism of ${nameA} as the core. Bolt on the distribution trick that made ${nameB} dangerous. Apply the twist without mercy, then test the hybrid on a small, honest audience before scaling anything.`,
    promise: `The reach of one parent with the conversion of the other, in a single coherent move.`,
  };
  return JSON.stringify(obj);
}

function crownJudgeReply(prompt: string): string {
  const ids = [...prompt.matchAll(/ID (g\d+-\d+)/g)].map((m) => m[1]);
  const winner = ids.reduce((best, id) =>
    hashString(id + "::crown") > hashString(best + "::crown") ? id : best,
  );
  return JSON.stringify({
    winnerId: winner,
    why: "It pairs the most credible mechanism with the clearest route to the goal, and its risks are the kind that can be managed rather than merely hoped away.",
    inherited: [
      "a concrete first step that needs no permission",
      "a distribution trick borrowed from its second parent",
      "a weekly measurement ritual that keeps it honest",
    ],
  });
}

function crownWriteReply(prompt: string): string {
  const title = between(prompt, "Winning approach:");
  const question = between(prompt, "Question:");
  const risk = pick(RISKS, hashString(prompt) >>> 4);
  return [
    `${title}`,
    ``,
    `The question on the table: ${question}`,
    ``,
    `The move`,
    `Commit to ${title} as the single main effort for the next thirty days. Everything else is support. Week one is for the smallest version that could possibly work: build it rough, put it in front of real people, and watch what they do rather than what they say.`,
    ``,
    `How it unfolds`,
    `Days 1 to 7: assemble the core offer and the founding audience. Days 8 to 14: run the first live test and record the one number that matters. Days 15 to 21: fix the single biggest leak the number exposes, nothing else. Days 22 to 30: widen the channel that worked and write down the playbook so the result can repeat without heroics.`,
    ``,
    `What success looks like`,
    `By day thirty there is visible, countable movement toward the goal, a short list of what worked, and a shorter list of what to stop. The approach earns its next month on evidence.`,
    ``,
    `The honest risk`,
    `The main threat is ${risk}. The guardrail is the weekly review: if the number has not moved twice in a row, change the mechanism, not the goal.`,
  ].join("\n");
}

export class FakeTransport implements ModelTransport {
  readonly kind = "fake" as const;
  private readonly delayMs: number;

  constructor(opts: { delayMs?: number } = {}) {
    this.delayMs = opts.delayMs ?? 0;
  }

  async generate(req: GenerateRequest): Promise<GenerateResult> {
    if (this.delayMs > 0) {
      await new Promise((r) => setTimeout(r, this.delayMs));
    }
    let text: string;
    switch (req.purpose) {
      case "spawn":
        text = spawnReply(req.prompt);
        break;
      case "score":
        text = scoreReply(req.prompt);
        break;
      case "breed":
        text = breedReply(req.prompt);
        break;
      case "crown_judge":
        text = crownJudgeReply(req.prompt);
        break;
      case "crown_write":
        text = crownWriteReply(req.prompt);
        break;
      default:
        text = JSON.stringify({ note: "demo reply" });
    }
    return {
      text,
      requestedMode: req.mode,
      actualMode: "demo",
      latencyMs: this.delayMs,
    };
  }

  async probeDevice(): Promise<DeviceProbe> {
    return {
      status: "unknown",
      detail:
        "Demo transport is active, so no live model is connected and on device availability cannot be probed.",
    };
  }

  async prepareDevice(): Promise<void> {
    // Nothing to warm up in demo mode.
  }
}

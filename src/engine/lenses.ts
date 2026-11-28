export interface Lens {
  name: string;
  instruction: string;
}

/**
 * Structural lenses. Every spawned candidate is forced through one lens, so
 * the population spreads across genuinely different shapes of answer instead
 * of paraphrasing a single idea twenty four times.
 */
export const LENSES: Lens[] = [
  { name: "Contrarian", instruction: "Argue the opposite of the obvious answer and make it credible." },
  { name: "First principles", instruction: "Strip the problem to its basic truths and rebuild the answer from them." },
  { name: "Analogy", instruction: "Import a proven pattern from a completely different field and adapt it." },
  { name: "Constraint flip", instruction: "Treat the biggest apparent constraint as the central advantage." },
  { name: "Inversion", instruction: "Ask what would guarantee failure, then build the plan that avoids every item on that list." },
  { name: "Precedent", instruction: "Find who solved a version of this before and evolve their play rather than starting cold." },
  { name: "Subtraction", instruction: "Win by removing things: steps, costs, features, people, time." },
  { name: "Ten times scale", instruction: "Design the answer as if the scale were ten times larger than asked." },
  { name: "One tenth scale", instruction: "Design the answer as if only one tenth of the expected resources existed." },
  { name: "User journey", instruction: "Build the answer around the lived experience of the person it serves, moment by moment." },
  { name: "Incentives", instruction: "Follow the incentives of every actor involved and design so the right behaviour pays." },
  { name: "Second order effects", instruction: "Optimise for what happens after the first result lands, not the first result itself." },
  { name: "Historical rhyme", instruction: "Use the closest historical parallel and its outcome as the spine of the answer." },
  { name: "Cross industry transplant", instruction: "Take the operating model of an unrelated industry and transplant it whole." },
  { name: "Worst case first", instruction: "Start from the worst plausible outcome and engineer backwards until it cannot happen." },
  { name: "Resource reallocation", instruction: "Keep the total budget fixed and win purely by moving resources to where they bite." },
  { name: "Timing", instruction: "Make timing the weapon: earlier, later, sequenced or staged in a way rivals cannot copy quickly." },
  { name: "Distribution first", instruction: "Solve how the answer reaches people before refining the answer itself." },
  { name: "Price disruption", instruction: "Change the price structure so incumbents cannot respond without hurting themselves." },
  { name: "Ritual and habit", instruction: "Anchor the answer to a daily or weekly ritual so it compounds instead of fading." },
  { name: "Data asymmetry", instruction: "Exploit information one side has and the other side lacks." },
  { name: "Network effects", instruction: "Design so every additional participant makes the answer stronger for everyone else." },
  { name: "Craft and quality", instruction: "Win on being unmistakably better made than every alternative, at the same cost." },
  { name: "Speed", instruction: "Win by collapsing the time between decision and result far below the norm." },
];

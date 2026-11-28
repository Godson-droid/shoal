export interface ProofQuestion {
  category: string;
  question: string;
  goal: string;
}

/**
 * Twelve genuinely hard questions used by the Proof Run harness. Each one
 * is the kind of question where a single first answer is usually the wrong
 * one, which is exactly the ground Shoal was built for.
 */
export const PROOF_QUESTIONS: ProofQuestion[] = [
  {
    category: "Strategy",
    question: "A regional bank is losing young customers to fintech apps. What should it do in the next twelve months?",
    goal: "A plan the board could actually approve: specific, sequenced, honest about what to stop doing, and measurable within two quarters.",
  },
  {
    category: "Strategy",
    question: "A national railway carries fewer passengers every year while costs rise. How does it turn itself around without new government money?",
    goal: "A turnaround that works inside existing budgets, names the hard trade offs, and protects the routes people depend on.",
  },
  {
    category: "Product",
    question: "Design a budgeting app for market traders who are paid in cash daily and distrust banks.",
    goal: "A product concept grounded in how these users actually live, with a first version small enough to build in eight weeks.",
  },
  {
    category: "Product",
    question: "A language learning app has strong signups and weak day thirty retention. What product changes would fix retention?",
    goal: "Changes tied to real reasons people quit, each testable within a month, ranked by expected impact.",
  },
  {
    category: "Writing",
    question: "Write the opening of a novel about a lighthouse keeper who receives a letter from herself, dated fifty years in the future.",
    goal: "An opening that hooks within three paragraphs, establishes voice and mystery, and avoids every cliché of the genre.",
  },
  {
    category: "Writing",
    question: "A small bakery needs a launch story for its first ever savoury pastry line that will get local press coverage.",
    goal: "A story angle a local journalist would genuinely pick up, with the hook, the human detail and the photo moment spelled out.",
  },
  {
    category: "Negotiation",
    question: "A freelance designer is offered forty percent below their rate by a large client who promises future work. How should they respond?",
    goal: "A response strategy that protects the rate, keeps the relationship warm, and calls the bluff in the promise of future work.",
  },
  {
    category: "Negotiation",
    question: "Two cofounders disagree: one wants to raise prices, the other wants volume. How do they settle it without damaging the partnership?",
    goal: "A resolution process and a decision framework both can accept, with a test that lets evidence settle the argument.",
  },
  {
    category: "Study",
    question: "A medical student has six weeks to prepare for final exams covering two years of material. What study system gives the best chance of passing well?",
    goal: "A week by week system built on how memory actually works, with daily structure and a way to catch weak topics early.",
  },
  {
    category: "Study",
    question: "An adult learner wants to reach conversational French in ninety days while working full time. What is the plan?",
    goal: "A realistic daily plan under ninety minutes, sequenced by what unlocks conversation fastest, with weekly proof of progress.",
  },
  {
    category: "Business",
    question: "A profitable tailoring shop in a busy market wants a second revenue stream that does not need a second shop. What should it launch?",
    goal: "A second stream that uses the skills, machines and foot traffic the shop already has, with first month economics sketched.",
  },
  {
    category: "Business",
    question: "A small software studio keeps winning work but losing money on every project. What is broken and how do they fix it?",
    goal: "A diagnosis that separates pricing, scoping and delivery causes, with fixes ordered by cash impact.",
  },
];

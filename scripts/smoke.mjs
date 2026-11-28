/**
 * Smoke test: attempt one real Firebase AI Logic cloud call from Node,
 * using the same pinned firebase package and the committed public config.
 * Run with: npm run smoke
 *
 * Known constraint, recorded honestly: Firebase App Check on the web SDK
 * relies on a browser reCAPTCHA flow, so in Node the App Check token
 * exchange is expected to fail or be skipped, and an enforced backend may
 * reject the AI call. Whatever happens is printed exactly.
 */
import { initializeApp } from "firebase/app";
import { getAI, getGenerativeModel, GoogleAIBackend } from "firebase/ai";
import { firebaseConfig } from "../src/firebaseConfig.ts";

const app = initializeApp(firebaseConfig);
const ai = getAI(app, { backend: new GoogleAIBackend() });
const model = getGenerativeModel(ai, { model: "gemini-3.5-flash-lite" });

const started = Date.now();
try {
  const result = await model.generateContent(
    "Reply with exactly the word: shoal",
  );
  const text = result.response.text();
  console.log("SMOKE OK");
  console.log("latencyMs:", Date.now() - started);
  console.log("inferenceSource:", result.response.inferenceSource ?? "not reported");
  console.log("response:", text.slice(0, 200));
} catch (err) {
  console.log("SMOKE FAILED");
  console.log("latencyMs:", Date.now() - started);
  console.log("error:", err instanceof Error ? `${err.name}: ${err.message}` : String(err));
  process.exitCode = 2;
}

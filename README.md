# Shoal

Answers, bred not guessed.

Shoal is an evolutionary inference engine that runs on Firebase AI Logic. Give it a hard question and a clear bar for what a great answer must achieve. Instead of returning the first thing a model thinks of, Shoal grows a population of candidate answers on your own device, lets them compete across generations, and spends exactly one deep cloud call on the lineage that earned it.

Live app: https://godson-droid.github.io/shoal/

## Why this exists

A single prompt returns a single guess, and the first guess at a hard question is usually the wrong one. The models available to a web app now come in two very different shapes. The model inside Chrome is small, private and free to call as often as you like. The model in the cloud is deep, and every call counts. Almost every app picks one of them. Shoal is built on the asymmetry between the two: abundance is free on the device, so abundance and selection pressure live there, while cloud depth is spent once, at the end, on a winner that has already survived three generations of competition.

## How the mechanism works

1. Spawn. The on device model invents a starting population of candidate approaches, 24 by default. Every candidate is forced through a distinct structural lens, such as contrarian, first principles, analogy, inversion or constraint flip, so the population spreads across genuinely different shapes of answer instead of paraphrasing one idea many times.
2. Score and cull. The on device model scores every candidate against your goal on four axes: fit, novelty, feasibility and impact. The engine then applies the cut mechanically by score. The bottom of the table dies on screen, in public, with its score attached.
3. Breed. Survivors are recombined in pairs, taking the strongest mechanism of each parent, and every child receives a deliberate mutation twist. The new generation is scored and culled again. Across three generations the population narrows from 24 to 8 to 4 to 2 finalists.
4. Crown. The two finalists alone go to the cloud. One Gemini call judges them and names the winner, why it won, and what it inherited from its lineage. A second and final cloud call writes the complete deliverable, expanding the winning approach into something a person can act on.

A full run makes dozens of on device calls and at most two cloud calls. Every call is written to an append only ledger with its stage, its candidate ids, the mode that was requested, the mode that actually ran, and its latency. If the browser cannot run the on device model and the SDK falls back to the cloud, the ledger says so, call by call. The ledger is visible in the app at all times and every run exports as JSON.

## How Firebase AI Logic is used

All inference in Shoal goes through Firebase AI Logic. There are no direct calls to any other model API anywhere in the codebase.

1. The evolution stages run on a hybrid model created with InferenceMode.PREFER_ON_DEVICE. In Chrome on desktop this resolves to Gemini Nano through the Chrome Prompt API, and falls back to a cloud hosted Gemini model when the device model is unavailable. The SDK reports where each response actually came from through response.inferenceSource, and that value is what the ledger records.
2. The crown runs on a cloud Gemini model, gemini-3.5-flash, because that is where depth belongs. The judging call asks for structured JSON output so the verdict can be parsed mechanically.
3. Firebase App Check is initialised before the first AI call, using the Fraud Defense provider (reCAPTCHA Enterprise) registered for this project, with enforcement switched on for AI Logic in the Firebase console.
4. The Firebase configuration committed in src/firebaseConfig.ts contains only public web app identifiers. Access is governed by App Check, not by hiding the config.

## The Proof Run

The app ships with a proof harness: twelve fixed hard questions across strategy, product, writing, negotiation, study and business. Running the set executes the full pipeline on each question and aggregates the evidence, candidates spawned, candidates bred, calls by actual mode, crown calls spent, durations and winner titles, with a JSON export. It exists so the claims on this page can be checked rather than believed.

## Demo Mode

If Firebase cannot initialise in a browser, or you simply want to explore the interface, the Ask screen offers a Demo Mode. It runs the same engine on scripted, deterministic material with no network and no model. Demo runs are badged in the header at all times, and their ledger entries record the actual mode as demo. A demo run is never presented as a live one.

## Run it locally

You need Node.js 20 or newer.

1. Clone this repository and enter the folder.
2. Run npm install.
3. Run npm run dev and open the local address Vite prints.
4. To run the test suite, run npm test. To produce the production build, run npm run build.

The committed Firebase configuration points at the Shoal project, so the live path works out of the box in a supporting browser. To develop against your own Firebase project, replace the values in src/firebaseConfig.ts with your own web app configuration, enable AI Logic with the Gemini Developer API provider, and register App Check for your app.

## Turning on the on device model in Chrome

On device inference needs Chrome on desktop, version 139 or newer, with Gemini Nano available.

1. Update Chrome to the latest version.
2. Open chrome://flags and enable the flag named prompt-api-for-gemini-nano-multimodal-input, then restart Chrome.
3. Open the Shoal app, use the probe button on the Ask screen to check availability, and start a run. The first on device request may download the model; the app shows download progress while it warms up.
4. If the model is unavailable, Shoal still runs end to end on the cloud fallback, and the ledger records every fallback honestly.

For local development with App Check enforcement on, set the environment variable VITE_APPCHECK_DEBUG to the string true before starting the dev server, load the app once, and register the debug token printed in the browser console under App Check in the Firebase console. Never enable that flag in a production build.

## Project shape

1. src/engine holds the transport agnostic evolution engine, the lens set, the prompt builders and parsers, the ledger, and the proof question set.
2. src/transport holds the two transports behind one interface: the live Firebase transport and the deterministic demo transport.
3. src/views holds the four screens: Ask, Evolution, Result and Proof Run.
4. tests holds the Vitest suite that proves the population counts, the parentage rules, the culling counts, the one ledger entry per call invariant and the two cloud call ceiling.

## Licence

Apache License 2.0. See the LICENSE file in this repository.

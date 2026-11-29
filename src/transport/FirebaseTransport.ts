import { getApps, initializeApp, type FirebaseApp } from "firebase/app";
import {
  ReCaptchaEnterpriseProvider,
  initializeAppCheck,
  type AppCheck,
} from "firebase/app-check";
import {
  GoogleAIBackend,
  InferenceMode,
  InferenceSource,
  getAI,
  getGenerativeModel,
  type GenerativeModel,
} from "firebase/ai";
import { appCheckSiteKey, firebaseConfig } from "../firebaseConfig";
import { withQuotaRetry } from "./quotaRetry";
import { withCallTimeout } from "./callTimeout";
import { RollingRateLimiter } from "./rateLimiter";
import type {
  DeviceProbe,
  GenerateRequest,
  GenerateResult,
  ModelTransport,
} from "./types";

/**
 * Live transport. Every call goes through Firebase AI Logic:
 *  - Evolution stages run on a hybrid model set to prefer on device
 *    inference (Gemini Nano in Chrome) with an automatic cloud fallback.
 *    The SDK reports where each call actually ran through
 *    response.inferenceSource, and that is what the ledger records.
 *  - The crown runs on a cloud Gemini model, where the depth lives.
 * App Check is initialised before the first AI call, using the Fraud
 * Defense (reCAPTCHA Enterprise) provider registered for this project.
 * Every generate call start is proactively paced by a shared rolling
 * rate limiter (see rateLimiter.ts): at most 12 calls start in any 60
 * second window across all models, under the free tier's 15 requests
 * per minute cap. The limiter applies to transport calls regardless of
 * where they land, so on a browser where hybrid calls run on device
 * the pacing is harmless. As a backstop, each call is also wrapped in
 * a quota retry (see quotaRetry.ts): a 429 waits out the quota window
 * and retries the same call instead of halting the run. Each single
 * SDK attempt is additionally raced against a per attempt timeout
 * (see callTimeout.ts), so a generateContent promise that never
 * settles fails that call instead of stalling the run forever.
 * The debug provider is available only behind the VITE_APPCHECK_DEBUG
 * environment flag, for local development with a registered debug token.
 */

const CLOUD_FALLBACK_MODEL = "gemini-3.5-flash-lite";
const CROWN_MODEL = "gemini-3.5-flash";

export class FirebaseTransport implements ModelTransport {
  readonly kind = "firebase" as const;
  private app: FirebaseApp;
  private appCheck: AppCheck;
  private deviceModel: GenerativeModel;
  private crownModel: GenerativeModel;
  private crownJudgeModel: GenerativeModel;
  private devicePrepared = false;
  /** Shared pacing across all models: 12 starts per rolling minute. */
  private limiter = new RollingRateLimiter();

  constructor() {
    this.app = getApps().length
      ? getApps()[0]
      : initializeApp(firebaseConfig);

    if (import.meta.env.VITE_APPCHECK_DEBUG === "true") {
      // Local development only, and only with a debug token registered in
      // the Firebase console. Setting this global switches the SDK into
      // App Check debug mode; it is never set in a production build.
      (self as unknown as { FIREBASE_APPCHECK_DEBUG_TOKEN: boolean }).FIREBASE_APPCHECK_DEBUG_TOKEN = true;
    }
    this.appCheck = initializeAppCheck(this.app, {
      provider: new ReCaptchaEnterpriseProvider(appCheckSiteKey),
      isTokenAutoRefreshEnabled: true,
    });
    void this.appCheck;

    const ai = getAI(this.app, { backend: new GoogleAIBackend() });

    this.deviceModel = getGenerativeModel(ai, {
      mode: InferenceMode.PREFER_ON_DEVICE,
      inCloudParams: {
        model: CLOUD_FALLBACK_MODEL,
        generationConfig: { temperature: 0.9, maxOutputTokens: 2048 },
      },
      onDeviceParams: {
        createOptions: {
          expectedInputs: [{ type: "text", languages: ["en"] }],
          expectedOutputs: [{ type: "text", languages: ["en"] }],
        },
      },
    });

    this.crownModel = getGenerativeModel(ai, {
      model: CROWN_MODEL,
      generationConfig: { temperature: 0.7, maxOutputTokens: 8192 },
    });

    this.crownJudgeModel = getGenerativeModel(ai, {
      model: CROWN_MODEL,
      generationConfig: {
        temperature: 0.3,
        maxOutputTokens: 1024,
        responseMimeType: "application/json",
      },
    });
  }

  /** Must be called from a user gesture before the first device request. */
  async prepareDevice(onProgress?: (progress: number) => void): Promise<void> {
    if (this.devicePrepared) return;
    try {
      // Bounded like every other wait in the transport: a device
      // model initialisation that never settles must not park the
      // run start forever. A timeout lands in the same catch as any
      // other preparation failure, and hybrid mode falls back to
      // the cloud per call, exactly as an unavailable model does.
      await withCallTimeout(() =>
        this.deviceModel.initializeDeviceModel(onProgress),
      );
      this.devicePrepared = true;
    } catch {
      // The device model may be unavailable in this browser. Hybrid mode
      // will fall back to the cloud, and the ledger will say so per call.
      this.devicePrepared = true;
    }
  }

  async probeDevice(): Promise<DeviceProbe> {
    const lm = (globalThis as { LanguageModel?: { availability?: () => Promise<string> } }).LanguageModel;
    if (lm && typeof lm.availability === "function") {
      try {
        const a = await lm.availability();
        switch (a) {
          case "available":
            return { status: "available", detail: "Gemini Nano is downloaded and ready in this Chrome." };
          case "downloadable":
            return { status: "downloadable", detail: "Gemini Nano can be downloaded in this Chrome. The first run will fetch it." };
          case "downloading":
            return { status: "downloading", detail: "Gemini Nano is downloading in this Chrome right now." };
          default:
            return { status: "unavailable", detail: "Chrome reports the on device model as unavailable here." };
        }
      } catch {
        // Fall through to the SDK level probe below.
      }
    }
    try {
      await this.deviceModel.initializeDeviceModel();
      return { status: "available", detail: "The Firebase SDK initialised the on device model." };
    } catch (err) {
      return {
        status: "unavailable",
        detail:
          "On device inference is not available in this browser. Shoal will run its evolution on the cloud fallback, and the ledger will record every call honestly. " +
          (err instanceof Error ? err.message : ""),
      };
    }
  }

  async generate(req: GenerateRequest): Promise<GenerateResult> {
    const start = performance.now();
    if (req.mode === "on_device") {
      const result = await withQuotaRetry(async () => {
        await this.limiter.acquire();
        return withCallTimeout(() => this.deviceModel.generateContent(req.prompt));
      });
      const source = result.response.inferenceSource;
      return {
        text: result.response.text(),
        requestedMode: req.mode,
        actualMode: source === InferenceSource.ON_DEVICE ? "on_device" : "cloud",
        latencyMs: performance.now() - start,
      };
    }
    const model = req.purpose === "crown_judge" ? this.crownJudgeModel : this.crownModel;
    const result = await withQuotaRetry(async () => {
      await this.limiter.acquire();
      return withCallTimeout(() => model.generateContent(req.prompt));
    });
    return {
      text: result.response.text(),
      requestedMode: req.mode,
      actualMode: "cloud",
      latencyMs: performance.now() - start,
    };
  }
}

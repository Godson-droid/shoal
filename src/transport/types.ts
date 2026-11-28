/**
 * The single doorway every model call in Shoal walks through.
 * The evolution engine only ever talks to this interface, so the ledger can
 * account for every call and the UI can swap between the live Firebase
 * transport and the labelled demo transport without touching the engine.
 */

export type RequestedMode = "on_device" | "cloud";

/**
 * Where a call actually ran, as reported by the SDK (never assumed).
 * "demo" marks calls served by the offline demo transport.
 */
export type ActualMode = "on_device" | "cloud" | "demo";

export interface GenerateRequest {
  prompt: string;
  mode: RequestedMode;
  /** Stage identifier, e.g. "spawn", "score", "breed", "crown_judge". */
  purpose: string;
  temperature?: number;
}

export interface GenerateResult {
  text: string;
  requestedMode: RequestedMode;
  actualMode: ActualMode;
  latencyMs: number;
}

export type DeviceProbeStatus =
  | "available"
  | "downloadable"
  | "downloading"
  | "unavailable"
  | "unknown";

export interface DeviceProbe {
  status: DeviceProbeStatus;
  detail: string;
}

export interface ModelTransport {
  readonly kind: "firebase" | "fake";
  generate(req: GenerateRequest): Promise<GenerateResult>;
  /** Report whether on device inference can run in this browser. */
  probeDevice(): Promise<DeviceProbe>;
  /** Warm up the on device model. Must be called from a user gesture. */
  prepareDevice(onProgress?: (progress: number) => void): Promise<void>;
}

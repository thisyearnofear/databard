import fs from "node:fs/promises";
import path from "path";
import { getDataDir, getDataPath } from "./data-dir";
import {
  emptyProbeRequestLoopState,
  PROBE_REQUEST_LOOP_VERSION,
  type ProbeRequestLoopState,
} from "./probe-request-loop";
import { serial } from "./serial-queue";

const REQUEST_LOOP_FILE = getDataPath("probe-request-loop.json");
export const REQUEST_EVIDENCE_DIRNAME = "probe-request-evidence";

export function requestEvidenceDir(): string {
  return path.join(getDataDir(), REQUEST_EVIDENCE_DIRNAME);
}

function validState(value: unknown): value is ProbeRequestLoopState {
  const state = value as ProbeRequestLoopState;
  return Boolean(
    state &&
      state.version === PROBE_REQUEST_LOOP_VERSION &&
      typeof state.latestScannedBlock === "number" &&
      Array.isArray(state.records),
  );
}

export async function loadProbeRequestLoopState(): Promise<ProbeRequestLoopState> {
  try {
    const parsed = JSON.parse(await fs.readFile(REQUEST_LOOP_FILE, "utf8"));
    if (!validState(parsed)) return emptyProbeRequestLoopState();
    return parsed;
  } catch {
    return emptyProbeRequestLoopState();
  }
}

export async function saveProbeRequestLoopState(state: ProbeRequestLoopState): Promise<void> {
  await fs.mkdir(getDataDir(), { recursive: true });
  state.generatedAt = new Date().toISOString();
  const tmp = `${REQUEST_LOOP_FILE}.tmp`;
  await fs.writeFile(tmp, JSON.stringify(state, null, 2) + "\n", "utf8");
  await fs.rename(tmp, REQUEST_LOOP_FILE);
}

export async function updateProbeRequestLoopState<T>(
  update: (state: ProbeRequestLoopState) => Promise<T> | T,
): Promise<{ state: ProbeRequestLoopState; result: T }> {
  return serial("probe-request-loop", async () => {
    const state = await loadProbeRequestLoopState();
    const result = await update(state);
    await saveProbeRequestLoopState(state);
    return { state, result };
  });
}

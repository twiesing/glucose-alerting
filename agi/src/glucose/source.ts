import type { History } from "./types.js";
import { loadEnv } from "../env.js";
import { DemoSource } from "./demo.js";
import { ApiSource } from "./api.js";
import { logStderr } from "../agi.js";

export interface GlucoseSource {
  getHistory(): Promise<History>;
}

export async function selectSource(): Promise<GlucoseSource> {
  const env = loadEnv();
  if (env.api) {
    logStderr(`source: ApiSource (${env.api.url})`);
    return new ApiSource(env.api);
  }
  logStderr("source: DemoSource (fallback)");
  return new DemoSource();
}

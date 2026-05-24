import type { GlucoseSource } from "./source.js";
import type { History, Reading } from "./types.js";
import { computeTrend } from "./trend.js";

export class DemoSource implements GlucoseSource {
  async getHistory(): Promise<History> {
    // Seed pro 5-Minuten-Slot, damit Werte über die Demo-Anrufe hinweg stabil sind.
    const seed = Math.floor(Date.now() / 300_000);
    const rand = mulberry32(seed);
    const now = new Date();
    let val = 95 + Math.floor(rand() * 65);
    const readings: Reading[] = [];
    for (let i = 24; i > 0; i--) {
      val += Math.floor(rand() * 17) - 8;
      val = Math.max(60, Math.min(260, val));
      readings.push({ when: new Date(now.getTime() - i * 5 * 60_000), mgdl: val });
    }
    return { readings, trend: computeTrend(readings) };
  }
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

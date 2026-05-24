import { z } from "zod";
import type { GlucoseSource } from "./source.js";
import type { History, Reading, Trend } from "./types.js";
import { computeTrend } from "./trend.js";

const AnnouncementSchema = z.object({
  trend: z.string(),
  history: z.array(z.object({ t: z.number(), v: z.number() })),
});

const TRENDS: readonly Trend[] = [
  "stark steigend",
  "steigend",
  "stabil",
  "fallend",
  "stark fallend",
];

function asTrend(raw: string): Trend | null {
  return TRENDS.find((t) => t === raw) ?? null;
}

export interface ApiConfig {
  url: string;
  token: string;
}

export class ApiSource implements GlucoseSource {
  constructor(private readonly cfg: ApiConfig) {}

  async getHistory(): Promise<History> {
    const res = await fetch(`${this.cfg.url}/announcement`, {
      headers: { Authorization: `Bearer ${this.cfg.token}` },
    });
    if (!res.ok) throw new Error(`api /announcement ${res.status}: ${await res.text()}`);
    const ann = AnnouncementSchema.parse(await res.json());
    const readings: Reading[] = ann.history.map(({ t, v }) => ({ when: new Date(t), mgdl: v }));
    const trend = asTrend(ann.trend) ?? computeTrend(readings);
    return { readings, trend };
  }
}

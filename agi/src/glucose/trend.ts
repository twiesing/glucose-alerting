import type { Reading, Trend } from "./types.js";

export function computeTrend(readings: readonly Reading[]): Trend {
  if (readings.length < 3) return "stabil";
  const last = readings[readings.length - 1]!;
  const prev = readings[readings.length - 3]!;
  const delta = last.mgdl - prev.mgdl;
  if (delta >= 15) return "stark steigend";
  if (delta >= 5) return "steigend";
  if (delta <= -15) return "stark fallend";
  if (delta <= -5) return "fallend";
  return "stabil";
}

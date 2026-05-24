import type { DexcomReading } from "./dexcom.js";
import { dexcomTrendToGerman } from "./dexcom.js";
import type { AlarmReason } from "./alarm.js";

export interface Announcement {
  trend: string;
  history: Array<{ t: number; v: number }>;
}

export function buildAnnouncement(readings: DexcomReading[]): Announcement {
  const sorted = [...readings].sort((a, b) => a.when.getTime() - b.when.getTime());
  const latest = sorted[sorted.length - 1];
  if (!latest) throw new Error("buildAnnouncement: no readings");
  return {
    trend: dexcomTrendToGerman(latest.trend),
    history: sorted.map((r) => ({ t: r.when.getTime(), v: r.mgdl })),
  };
}

// Channel variables sind auf ~1024 Zeichen begrenzt, deshalb nur kleine
// Metadaten durchreichen. Den vollen Verlauf zieht das AGI per HTTP nach.
export function buildChannelVars(
  _readings: DexcomReading[],
  reason: AlarmReason,
): Record<string, string> {
  return {
    GLUCOSE_REASON: reason,
  };
}

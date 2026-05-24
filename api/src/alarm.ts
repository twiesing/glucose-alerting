import type { DexcomReading } from "./dexcom.js";
import type { AppEnv } from "./env.js";

export type AlarmReason = "low" | "high" | "manual";

export interface AlarmDecision {
  shouldAlarm: boolean;
  reason: AlarmReason | null;
}

export function decideAlarm(latest: DexcomReading, cfg: AppEnv["alarm"]): AlarmDecision {
  if (latest.mgdl <= cfg.lowMgdl) return { shouldAlarm: true, reason: "low" };
  if (latest.mgdl >= cfg.highMgdl) return { shouldAlarm: true, reason: "high" };
  // Rapid drop into pre-low range
  if (latest.mgdl < cfg.lowMgdl + 20 && (latest.trend === "DoubleDown" || latest.trend === "SingleDown")) {
    return { shouldAlarm: true, reason: "low" };
  }
  return { shouldAlarm: false, reason: null };
}

export class Cooldown {
  private lastAt = 0;
  constructor(private readonly minutes: number) {}
  check(): boolean {
    return Date.now() - this.lastAt >= this.minutes * 60_000;
  }
  mark(): void {
    this.lastAt = Date.now();
  }
  remainingMs(): number {
    return Math.max(0, this.minutes * 60_000 - (Date.now() - this.lastAt));
  }
}

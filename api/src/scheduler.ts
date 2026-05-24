import type { FastifyBaseLogger } from "fastify";
import type { DexcomClient, DexcomReading } from "./dexcom.js";
import type { AriClient } from "./ari.js";
import type { AppEnv } from "./env.js";
import { Cooldown, decideAlarm, type AlarmReason } from "./alarm.js";
import { buildChannelVars } from "./payload.js";

const RING_TIMEOUT_MS = 60_000;
const POLL_INTERVAL_MS = 1500;

export interface AlarmAttempt {
  number: string;
  label: string;
  channelId: string | null;
  answered: boolean;
}

export interface AlarmResult {
  reason: AlarmReason;
  answered: boolean;
  reachedVia: string | null;
  attempts: AlarmAttempt[];
}

function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

export class Scheduler {
  readonly cooldown: Cooldown;
  private timer: NodeJS.Timeout | null = null;
  private running = false;
  lastAlarm: AlarmResult | null = null;
  lastAlarmAt: number | null = null;

  constructor(
    private readonly env: AppEnv,
    private readonly dexcom: DexcomClient,
    private readonly ari: AriClient,
    private readonly log: FastifyBaseLogger,
  ) {
    this.cooldown = new Cooldown(env.alarm.cooldownMin);
  }

  start(): void {
    const intervalMs = this.env.alarm.pollIntervalMin * 60_000;
    this.log.info(`scheduler: polling every ${this.env.alarm.pollIntervalMin} min`);
    this.timer = setInterval(() => this.tick(), intervalMs);
    void this.tick();
  }

  stop(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  private async tick(): Promise<void> {
    if (this.running) return;
    this.running = true;
    try {
      const readings = await this.dexcom.getLatestReadings();
      const latest = readings[0];
      if (!latest) {
        this.log.warn("scheduler: no readings");
        return;
      }
      const decision = decideAlarm(latest, this.env.alarm);
      this.log.info(
        { mgdl: latest.mgdl, trend: latest.trend, decision, cooldownOk: this.cooldown.check() },
        "scheduler: tick",
      );
      if (decision.shouldAlarm && decision.reason && this.cooldown.check()) {
        await this.fireAlarm(decision.reason);
      }
    } catch (err) {
      this.log.error({ err }, "scheduler: tick failed");
    } finally {
      this.running = false;
    }
  }

  async fireAlarm(reason: AlarmReason): Promise<AlarmResult> {
    const readings = await this.dexcom.getLatestReadings();
    const variables = buildChannelVars(readings, reason);

    const plan: Array<{ number: string; label: string }> = [
      { number: this.env.alarm.target, label: "primary-1" },
      { number: this.env.alarm.target, label: "primary-2" },
    ];
    if (this.env.alarm.fallback) {
      plan.push({ number: this.env.alarm.fallback, label: "fallback" });
    }

    const attempts: AlarmAttempt[] = [];
    let reachedVia: string | null = null;
    for (const step of plan) {
      this.log.info({ attempt: step.label, number: step.number }, "alarm: trying");
      const endpoint = this.ari.endpointFor(step.number);
      const attempt: AlarmAttempt = { ...step, channelId: null, answered: false };
      try {
        const { id } = await this.ari.originate(endpoint, variables);
        attempt.channelId = id;
        attempt.answered = await this.waitForAnswer(id);
      } catch (err) {
        this.log.error({ err, attempt: step.label }, "alarm: originate failed");
      }
      attempts.push(attempt);
      if (attempt.answered) {
        reachedVia = step.label;
        break;
      }
    }

    const result: AlarmResult = { reason, answered: reachedVia !== null, reachedVia, attempts };
    this.lastAlarm = result;
    this.lastAlarmAt = Date.now();
    if (result.answered) {
      this.cooldown.mark();
      this.log.info({ reachedVia }, "alarm: answered — cooldown set");
    } else {
      this.log.warn("alarm: nobody answered");
    }
    return result;
  }

  private async waitForAnswer(channelId: string): Promise<boolean> {
    const start = Date.now();
    while (Date.now() - start < RING_TIMEOUT_MS) {
      await sleep(POLL_INTERVAL_MS);
      const ch = await this.ari.getChannel(channelId).catch(() => null);
      if (!ch) return false;
      if (ch.state === "Up") return true;
    }
    await this.ari.hangup(channelId).catch(() => undefined);
    return false;
  }
}

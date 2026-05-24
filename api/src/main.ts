import Fastify from "fastify";
import { readFile } from "node:fs/promises";
import { loadEnv } from "./env.js";
import { DexcomClient } from "./dexcom.js";
import { AriClient } from "./ari.js";
import { Scheduler } from "./scheduler.js";
import { buildAnnouncement } from "./payload.js";
import { recommendationFor } from "./recommendation.js";
import { dexcomTrendToGerman } from "./dexcom.js";
import { HTML } from "./ui.js";

const CALL_LOG = "/var/spool/asterisk/glucose-calls.log";

const env = loadEnv();
const app = Fastify({ logger: true });
const dexcom = new DexcomClient(env.dexcom);
const ari = new AriClient(env.ari);
const scheduler = new Scheduler(env, dexcom, ari, app.log);

app.addHook("onRequest", async (req, reply) => {
  if (req.url === "/health" || req.url === "/") return;
  if (req.headers.authorization !== `Bearer ${env.apiToken}`) {
    return reply.code(401).send({ error: "unauthorized" });
  }
});

app.get("/", async (_req, reply) => reply.type("text/html; charset=utf-8").send(HTML));

app.get("/health", async () => ({ ok: true }));

app.get("/current", async () => {
  const readings = await dexcom.getLatestReadings(60, 12);
  return { readings };
});

app.get("/announcement", async (_req, reply) => {
  const readings = await dexcom.getLatestReadings();
  if (readings.length === 0) return reply.code(503).send({ error: "no readings" });
  return buildAnnouncement(readings);
});

app.get("/state", async (_req, reply) => {
  const readings = await dexcom.getLatestReadings(30, 1);
  const latest = readings[0];
  if (!latest) return reply.code(503).send({ error: "no readings" });
  return {
    current: {
      mgdl: latest.mgdl,
      trend: dexcomTrendToGerman(latest.trend),
      when: latest.when.getTime(),
    },
    recommendation: recommendationFor(latest),
    cooldown: {
      active: !scheduler.cooldown.check(),
      remainingSec: Math.round(scheduler.cooldown.remainingMs() / 1000),
    },
    lastAlarm: scheduler.lastAlarm && scheduler.lastAlarmAt
      ? {
          at: scheduler.lastAlarmAt,
          reason: scheduler.lastAlarm.reason,
          answered: scheduler.lastAlarm.answered,
          reachedVia: scheduler.lastAlarm.reachedVia,
        }
      : null,
  };
});

app.get("/calls", async () => {
  try {
    const text = await readFile(CALL_LOG, "utf-8");
    const lines = text.split("\n").filter((l) => l.length > 0);
    return { lines };
  } catch {
    return { lines: [] };
  }
});

app.post("/alarm", async (_req, _reply) => {
  const result = await scheduler.fireAlarm("manual");
  return result;
});

const close = async (signal: string) => {
  app.log.info({ signal }, "shutting down");
  scheduler.stop();
  await app.close();
  process.exit(0);
};
process.on("SIGINT", () => void close("SIGINT"));
process.on("SIGTERM", () => void close("SIGTERM"));

try {
  await app.listen({ port: env.port, host: "0.0.0.0" });
  scheduler.start();
} catch (err) {
  app.log.error({ err }, "failed to start");
  process.exit(1);
}

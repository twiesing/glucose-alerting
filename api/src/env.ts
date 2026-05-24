import { z } from "zod";

const Schema = z.object({
  API_PORT: z.coerce.number().int().positive().default(8091),
  API_TOKEN: z.string().min(1),

  DEXCOM_USERNAME: z.string().min(1),
  DEXCOM_PASSWORD: z.string().min(1),
  DEXCOM_OUS: z
    .union([z.literal("true"), z.literal("false")])
    .default("true")
    .transform((v) => v === "true"),

  ARI_URL: z.string().url().default("http://127.0.0.1:8088/ari"),
  ARI_USER: z.string().min(1),
  ARI_PASSWORD: z.string().min(1),
  ARI_TRUNK: z.string().default("fritzbox"),
  ARI_CONTEXT: z.string().default("glucose-alarm"),
  ARI_EXTENSION: z.string().default("s"),
  ARI_CALLER_ID: z.string().optional(),
  ARI_TIMEOUT_SEC: z.coerce.number().int().positive().default(30),

  MY_MOBILE: z.string().min(1),
  FALLBACK_MOBILE: z.string().min(1).optional(),
  FRITZ_USER: z.string().min(1),

  GLUCOSE_LOW: z.coerce.number().int().positive().default(70),
  GLUCOSE_HIGH: z.coerce.number().int().positive().default(250),
  ALARM_COOLDOWN_MIN: z.coerce.number().int().nonnegative().default(30),
  POLL_INTERVAL_MIN: z.coerce.number().int().positive().default(5),
});

export type AppEnv = {
  port: number;
  apiToken: string;
  dexcom: { username: string; password: string; ous: boolean };
  ari: {
    url: string;
    user: string;
    password: string;
    trunk: string;
    context: string;
    extension: string;
    callerId: string;
    timeoutSec: number;
  };
  alarm: {
    target: string;
    fallback: string | null;
    lowMgdl: number;
    highMgdl: number;
    cooldownMin: number;
    pollIntervalMin: number;
  };
};

export function loadEnv(): AppEnv {
  const parsed = Schema.safeParse(process.env);
  if (!parsed.success) {
    const issues = parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("\n  ");
    throw new Error(`Invalid environment:\n  ${issues}`);
  }
  const e = parsed.data;
  return {
    port: e.API_PORT,
    apiToken: e.API_TOKEN,
    dexcom: { username: e.DEXCOM_USERNAME, password: e.DEXCOM_PASSWORD, ous: e.DEXCOM_OUS },
    ari: {
      url: e.ARI_URL.replace(/\/$/, ""),
      user: e.ARI_USER,
      password: e.ARI_PASSWORD,
      trunk: e.ARI_TRUNK,
      context: e.ARI_CONTEXT,
      extension: e.ARI_EXTENSION,
      callerId: e.ARI_CALLER_ID ?? e.FRITZ_USER,
      timeoutSec: e.ARI_TIMEOUT_SEC,
    },
    alarm: {
      target: e.MY_MOBILE,
      fallback: e.FALLBACK_MOBILE ?? null,
      lowMgdl: e.GLUCOSE_LOW,
      highMgdl: e.GLUCOSE_HIGH,
      cooldownMin: e.ALARM_COOLDOWN_MIN,
      pollIntervalMin: e.POLL_INTERVAL_MIN,
    },
  };
}

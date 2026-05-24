// Minimal client for the Dexcom Share API. Mirrors pydexcom's protocol.
// See: https://github.com/gagebenne/pydexcom

const APPLICATION_ID = "d89443d2-327c-4a6f-89e5-496bbb0317db";
const BASE_US = "https://share2.dexcom.com/ShareWebServices/Services";
const BASE_OUS = "https://shareous1.dexcom.com/ShareWebServices/Services";

const TREND_NAMES = [
  "None",
  "DoubleUp",
  "SingleUp",
  "FortyFiveUp",
  "Flat",
  "FortyFiveDown",
  "SingleDown",
  "DoubleDown",
  "NotComputable",
  "RateOutOfRange",
] as const;

export type DexcomTrend = (typeof TREND_NAMES)[number];

export interface DexcomReading {
  /** Unix timestamp millis */
  when: Date;
  mgdl: number;
  trend: DexcomTrend;
}

export interface DexcomConfig {
  username: string;
  password: string;
  ous: boolean;
}

export class DexcomClient {
  private sessionId: string | null = null;
  private accountId: string | null = null;
  private readonly base: string;

  constructor(private readonly cfg: DexcomConfig) {
    this.base = cfg.ous ? BASE_OUS : BASE_US;
  }

  async getLatestReadings(minutes = 1440, maxCount = 288): Promise<DexcomReading[]> {
    try {
      return await this.fetchReadings(minutes, maxCount);
    } catch (err) {
      if (err instanceof SessionExpiredError) {
        this.sessionId = null;
        return await this.fetchReadings(minutes, maxCount);
      }
      throw err;
    }
  }

  private async fetchReadings(minutes: number, maxCount: number): Promise<DexcomReading[]> {
    const session = await this.ensureSession();
    const url =
      `${this.base}/Publisher/ReadPublisherLatestGlucoseValues` +
      `?sessionId=${session}&minutes=${minutes}&maxCount=${maxCount}`;
    const res = await fetch(url, {
      method: "POST",
      headers: { Accept: "application/json", "User-Agent": "glucose-alarm/1.0" },
    });
    if (res.status === 500) {
      // Dexcom returns 500 with SessionIdNotFound when expired
      const body = await res.text();
      if (body.includes("SessionIdNotFound") || body.includes("SessionNotValid")) {
        throw new SessionExpiredError();
      }
      throw new Error(`Dexcom 500: ${body}`);
    }
    if (!res.ok) throw new Error(`Dexcom readings ${res.status}: ${await res.text()}`);
    const payload: unknown = await res.json();
    if (!Array.isArray(payload)) throw new Error("Dexcom readings: not an array");
    return payload.map((entry) => this.parseEntry(entry));
  }

  private parseEntry(entry: unknown): DexcomReading {
    if (!entry || typeof entry !== "object") throw new Error("Dexcom reading not an object");
    const e = entry as Record<string, unknown>;
    const value = e["Value"];
    const wt = e["WT"];
    const trend = e["Trend"];
    if (typeof value !== "number") throw new Error("Dexcom reading missing Value");
    if (typeof wt !== "string") throw new Error("Dexcom reading missing WT");
    const ts = this.parseWT(wt);
    const trendName = this.normalizeTrend(trend);
    return { mgdl: value, when: new Date(ts), trend: trendName };
  }

  private parseWT(wt: string): number {
    // Format: "Date(1700000000000)" or "Date(1700000000000+0000)"
    const match = wt.match(/Date\((-?\d+)/);
    if (!match) throw new Error(`Cannot parse Dexcom WT: ${wt}`);
    return Number.parseInt(match[1]!, 10);
  }

  private normalizeTrend(raw: unknown): DexcomTrend {
    if (typeof raw === "number" && raw >= 0 && raw < TREND_NAMES.length) {
      return TREND_NAMES[raw]!;
    }
    if (typeof raw === "string") {
      const found = TREND_NAMES.find((t) => t.toLowerCase() === raw.toLowerCase());
      if (found) return found;
    }
    return "None";
  }

  private async ensureSession(): Promise<string> {
    if (this.sessionId) return this.sessionId;
    if (!this.accountId) this.accountId = await this.fetchAccountId();
    this.sessionId = await this.fetchSessionId(this.accountId);
    return this.sessionId;
  }

  private async fetchAccountId(): Promise<string> {
    // Despite the name, AuthenticatePublisherAccount takes accountName and returns the accountId.
    return this.postJson(`${this.base}/General/AuthenticatePublisherAccount`, {
      accountName: this.cfg.username,
      password: this.cfg.password,
      applicationId: APPLICATION_ID,
    });
  }

  private async fetchSessionId(accountId: string): Promise<string> {
    return this.postJson(`${this.base}/General/LoginPublisherAccountById`, {
      accountId,
      password: this.cfg.password,
      applicationId: APPLICATION_ID,
    });
  }

  private async postJson(url: string, body: object): Promise<string> {
    const res = await fetch(url, {
      method: "POST",
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
        "User-Agent": "glucose-alarm/1.0",
      },
      body: JSON.stringify(body),
    });
    const text = await res.text();
    if (!res.ok) throw new Error(`Dexcom ${url} ${res.status}: ${text}`);
    // Response is a quoted UUID string, e.g. "\"abc-uuid\""
    return text.replace(/^"|"$/g, "");
  }
}

class SessionExpiredError extends Error {
  constructor() {
    super("Dexcom session expired");
  }
}

export function dexcomTrendToGerman(t: DexcomTrend): string {
  switch (t) {
    case "DoubleUp":
      return "stark steigend";
    case "SingleUp":
    case "FortyFiveUp":
      return "steigend";
    case "FortyFiveDown":
    case "SingleDown":
      return "fallend";
    case "DoubleDown":
      return "stark fallend";
    case "Flat":
      return "stabil";
    default:
      return "stabil";
  }
}

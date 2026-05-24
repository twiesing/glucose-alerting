import type { AppEnv } from "./env.js";

export interface ChannelInfo {
  id: string;
  state: string;
}

export class AriClient {
  private readonly authHeader: string;

  constructor(private readonly cfg: AppEnv["ari"]) {
    this.authHeader = "Basic " + Buffer.from(`${cfg.user}:${cfg.password}`).toString("base64");
  }

  endpointFor(number: string): string {
    return `PJSIP/${number}@${this.cfg.trunk}`;
  }

  async originate(endpoint: string, variables: Record<string, string>): Promise<{ id: string }> {
    const body = {
      endpoint,
      context: this.cfg.context,
      extension: this.cfg.extension,
      priority: 1,
      callerId: this.cfg.callerId,
      timeout: this.cfg.timeoutSec,
      variables,
    };
    const res = await fetch(`${this.cfg.url}/channels`, {
      method: "POST",
      headers: {
        Authorization: this.authHeader,
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify(body),
    });
    if (!res.ok) throw new Error(`ARI originate ${res.status}: ${await res.text()}`);
    const payload: unknown = await res.json();
    if (!payload || typeof payload !== "object" || !("id" in payload)) {
      throw new Error("ARI originate: unexpected response");
    }
    const id = (payload as { id: unknown }).id;
    if (typeof id !== "string") throw new Error("ARI originate: id missing");
    return { id };
  }

  async getChannel(id: string): Promise<ChannelInfo | null> {
    const res = await fetch(`${this.cfg.url}/channels/${encodeURIComponent(id)}`, {
      headers: { Authorization: this.authHeader, Accept: "application/json" },
    });
    if (res.status === 404) return null;
    if (!res.ok) throw new Error(`ARI getChannel ${res.status}: ${await res.text()}`);
    const payload: unknown = await res.json();
    if (!payload || typeof payload !== "object") throw new Error("ARI getChannel: bad payload");
    const state = (payload as { state?: unknown }).state;
    if (typeof state !== "string") throw new Error("ARI getChannel: state missing");
    return { id, state };
  }

  async hangup(id: string): Promise<void> {
    const res = await fetch(`${this.cfg.url}/channels/${encodeURIComponent(id)}`, {
      method: "DELETE",
      headers: { Authorization: this.authHeader },
    });
    if (!res.ok && res.status !== 404) {
      throw new Error(`ARI hangup ${res.status}: ${await res.text()}`);
    }
  }
}

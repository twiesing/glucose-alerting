import { createInterface } from "node:readline";

export class HangupError extends Error {
  constructor() {
    super("AGI channel closed (hangup)");
    this.name = "HangupError";
  }
}

const rl = createInterface({ input: process.stdin });
const lineQueue: string[] = [];
type Waiter = { resolve: (line: string) => void; reject: (err: Error) => void };
const waiters: Waiter[] = [];
let closed = false;

rl.on("line", (line) => {
  const w = waiters.shift();
  if (w) w.resolve(line);
  else lineQueue.push(line);
});

rl.on("close", () => {
  closed = true;
  const pending = waiters.splice(0);
  for (const w of pending) w.reject(new HangupError());
});

function readLine(): Promise<string> {
  const buffered = lineQueue.shift();
  if (buffered !== undefined) return Promise.resolve(buffered);
  if (closed) return Promise.reject(new HangupError());
  return new Promise((resolve, reject) => waiters.push({ resolve, reject }));
}

export type AgiEnv = Readonly<Record<string, string>>;

export async function readAgiEnv(): Promise<AgiEnv> {
  const env: Record<string, string> = {};
  while (true) {
    const line = (await readLine()).trim();
    if (!line) break;
    const idx = line.indexOf(":");
    if (idx === -1) continue;
    env[line.slice(0, idx).trim()] = line.slice(idx + 1).trim();
  }
  return env;
}

export interface AgiResponse {
  code: number;
  result: number;
  data: string;
}

export async function agi(cmd: string): Promise<AgiResponse> {
  process.stdout.write(cmd + "\n");
  const resp = await readLine();
  const match = resp.match(/^(\d{3})\s+result=(-?\d+)\s*(.*)$/);
  if (!match) return { code: 0, result: 0, data: resp };
  const code = Number(match[1]);
  const result = Number(match[2]);
  const tail = match[3] ?? "";
  const data = tail.startsWith("(") && tail.endsWith(")") ? tail.slice(1, -1) : tail;
  return { code, result, data };
}

export function logStderr(msg: string): void {
  process.stderr.write(`[glucose-agi] ${msg}\n`);
}

export async function streamFile(path: string, escapeDigits = ""): Promise<string> {
  const { result } = await agi(`STREAM FILE "${path}" "${escapeDigits}"`);
  if (result > 0 && escapeDigits.includes(String.fromCharCode(result))) {
    return String.fromCharCode(result);
  }
  return "";
}

export async function waitForDigit(timeoutMs = 5000): Promise<string> {
  const { result } = await agi(`WAIT FOR DIGIT ${timeoutMs}`);
  return result > 0 ? String.fromCharCode(result) : "";
}

export async function getVariable(name: string): Promise<string | null> {
  const { result, data } = await agi(`GET VARIABLE ${name}`);
  return result === 1 ? data : null;
}

export async function hangup(): Promise<void> {
  await agi("HANGUP").catch(() => undefined);
}

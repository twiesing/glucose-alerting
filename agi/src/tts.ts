import { createHash } from "node:crypto";
import { mkdir, access, unlink } from "node:fs/promises";
import { spawn } from "node:child_process";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { streamFile } from "./agi.js";

const SOUNDS_DIR = "/var/lib/asterisk/sounds/custom";
const PIPER_MODEL = process.env["PIPER_MODEL"] ?? "/opt/piper-voices/de_DE-thorsten-high.onnx";

async function exists(path: string): Promise<boolean> {
  try {
    await access(path);
    return true;
  } catch {
    return false;
  }
}

function run(cmd: string, args: string[], stdin?: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const proc = spawn(cmd, args, { stdio: ["pipe", "ignore", "pipe"] });
    let err = "";
    proc.stderr.on("data", (d: Buffer) => (err += d.toString()));
    proc.on("error", reject);
    proc.on("close", (code) => {
      if (code === 0) resolve();
      else reject(new Error(`${cmd} exited ${code}: ${err}`));
    });
    if (stdin !== undefined) proc.stdin.end(stdin);
    else proc.stdin.end();
  });
}

export async function synthesize(text: string): Promise<string> {
  await mkdir(SOUNDS_DIR, { recursive: true });
  // Include model path in digest so changing voice doesn't reuse old cache
  const digest = createHash("sha1").update(`${PIPER_MODEL}|${text}`).digest("hex").slice(0, 16);
  const base = join(SOUNDS_DIR, digest);
  // Asterisk-Konvention: .wav16 = 16 kHz mono PCM (HD-fähig), .wav = 8 kHz.
  // Asterisk transcodet runter, wenn die Leitung schmalbandig ist.
  const wav = `${base}.wav16`;
  if (await exists(wav)) return base;

  const raw = join(tmpdir(), `${digest}.piper.wav`);
  await run("piper", ["--model", PIPER_MODEL, "--output_file", raw], text);
  // .wav16 ist eine Asterisk-Konvention die sox nicht kennt → Typ explizit setzen.
  await run("sox", [raw, "-r", "16000", "-c", "1", "-b", "16", "-t", "wav", wav]);
  await unlink(raw).catch(() => undefined);
  return base;
}

export async function say(text: string, escapeDigits = "0123456789#*"): Promise<string> {
  const base = await synthesize(text);
  return streamFile(base, escapeDigits);
}

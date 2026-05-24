import { appendFile } from "node:fs/promises";
import { logStderr } from "./agi.js";

const CALL_LOG = "/var/spool/asterisk/glucose-calls.log";

function timestamp(): string {
  return new Date().toISOString().replace("T", " ").slice(0, 19);
}

export async function callLog(line: string): Promise<void> {
  try {
    await appendFile(CALL_LOG, `${timestamp()} ${line}\n`);
  } catch (err) {
    logStderr(`callLog error: ${err instanceof Error ? err.message : String(err)}`);
  }
}

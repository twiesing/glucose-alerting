#!/usr/bin/env node
import { HangupError, hangup, logStderr, readAgiEnv } from "./agi.js";
import { selectSource } from "./glucose/source.js";
import { callLog } from "./log.js";
import { GREETING_TEXT, runMenu } from "./menu.js";
import { agiIO } from "./io.agi.js";
import { DEFAULT_ESCAPE } from "./io.js";

async function main(): Promise<void> {
  const agiEnv = await readAgiEnv();
  const channel = agiEnv["agi_channel"] ?? "?";
  const caller = agiEnv["agi_callerid"] ?? "?";
  const dialed = agiEnv["agi_dnid"] ?? agiEnv["agi_extension"] ?? "?";
  logStderr(`AGI gestartet, channel=${channel}`);
  await callLog(`ANSWERED channel=${channel} caller=${caller} dialed=${dialed}`);

  const startedAt = Date.now();
  let presses: string[] = [];
  try {
    // Statische Begrüßung beginnt sofort, während im Hintergrund die Daten gezogen werden.
    const greetingPromise = agiIO.say(GREETING_TEXT, DEFAULT_ESCAPE);
    const historyPromise = (async () => {
      const source = await selectSource();
      return source.getHistory();
    })();
    const [initialDigit, history] = await Promise.all([greetingPromise, historyPromise]);
    const result = await runMenu(history, agiIO, initialDigit);
    presses = result.presses;
    await hangup();
  } finally {
    const duration = Math.round((Date.now() - startedAt) / 1000);
    await callLog(`HANGUP duration=${duration}s presses=${presses.join(",") || "-"}`);
  }
}

main()
  .then(() => process.exit(0))
  .catch(async (err) => {
    if (err instanceof HangupError) {
      // Channel hung up mid-call; HANGUP line was already written in main's finally.
      process.exit(0);
    }
    const msg = err instanceof Error ? `${err.name}: ${err.message}` : String(err);
    logStderr(`Fehler: ${msg}`);
    await callLog(`ERROR ${msg}`);
    process.exit(0);
  });

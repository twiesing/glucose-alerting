import { DemoSource } from "./glucose/demo.js";
import { runMenu } from "./menu.js";
import { terminalIO, closeTerminalIO } from "./io.terminal.js";

async function main(): Promise<void> {
  const source = new DemoSource();
  const history = await source.getHistory();
  const last = history.readings[history.readings.length - 1]!;

  process.stdout.write(
    `\n=== Glucose Demo (TerminalIO) ===\n` +
      `Aktueller Wert: ${last.mgdl} mg/dL · Trend: ${history.trend} · ` +
      `${history.readings.length} Messungen\n`,
  );

  const { presses } = await runMenu(history, terminalIO);
  process.stdout.write(`\nGedrückte Tasten: ${presses.join(",") || "(keine)"}\n`);
  closeTerminalIO();
}

main().catch((err) => {
  process.stderr.write(`Fehler: ${err instanceof Error ? err.message : String(err)}\n`);
  process.exit(1);
});

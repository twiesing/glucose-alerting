import * as readline from "node:readline/promises";
import { DEFAULT_ESCAPE, type MenuIO } from "./io.js";

const rl = readline.createInterface({ input: process.stdin, output: process.stdout });

export const terminalIO: MenuIO = {
  async say(text, escape = DEFAULT_ESCAPE) {
    process.stdout.write(`\n🔊 ${text}\n`);
    if (!escape) return "";
    const answer = (await rl.question(`   Eingabe [${escape}] (Enter=skip): `)).trim();
    if (answer.length === 0) return "";
    const ch = answer[0]!;
    return escape.includes(ch) ? ch : "";
  },
  async waitForDigit(timeoutMs = 5000) {
    const answer = (await rl.question(`⌨️  Taste (${timeoutMs}ms, Enter=hängt auf): `)).trim();
    return answer[0] ?? "";
  },
};

export function closeTerminalIO(): void {
  rl.close();
}

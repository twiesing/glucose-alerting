import { DEFAULT_ESCAPE, type MenuIO } from "./io.js";
import { recommendation } from "./glucose/recommendation.js";
import type { History } from "./glucose/types.js";

function formatValue(mgdl: number): string {
  return `${mgdl} Milligramm pro Deziliter`;
}

export const GREETING_TEXT = "Hallo. Hier ist dein Blutzucker-Alarm.";

function currentText(history: History): string {
  const last = history.readings[history.readings.length - 1]!;
  return (
    `Dein aktueller Wert beträgt ${formatValue(last.mgdl)}. ` +
    `Tendenz: ${history.trend}. ${recommendation(last, history.trend)}`
  );
}

function trendText(history: History): string {
  const lastHour = history.readings.slice(-12);
  const start = lastHour[0]!.mgdl;
  const end = lastHour[lastHour.length - 1]!.mgdl;
  const diff = end - start;
  const direction = diff > 0 ? "gestiegen" : diff < 0 ? "gefallen" : "stabil geblieben";
  return (
    `In der letzten Stunde ist dein Wert von ${start} auf ${end} ${direction}. ` +
    `Differenz: ${Math.abs(diff)} Milligramm pro Deziliter.`
  );
}

// Standard time-in-range nach ADA/ATTD-Konsens: 70–180 mg/dL.
const TIR_LOW = 70;
const TIR_HIGH = 180;

function dayText(history: History): string {
  const values = history.readings.map((r) => r.mgdl);
  const lo = Math.min(...values);
  const hi = Math.max(...values);
  const avg = Math.round(values.reduce((a, b) => a + b, 0) / values.length);
  const inRange = values.filter((v) => v >= TIR_LOW && v <= TIR_HIGH).length;
  const tir = Math.round((inRange / values.length) * 100);
  return (
    `Tagesübersicht. Minimum ${lo}, Maximum ${hi}, Durchschnitt ${avg} Milligramm pro Deziliter. ` +
    `Zeit im Zielbereich: ${tir} Prozent.`
  );
}

const MENU_TEXT = "1 für aktuellen Wert. 2 für Trend. 3 für Tagesübersicht.";
const IDLE_TIMEOUT_MS = 15_000;

export interface MenuResult {
  presses: string[];
}

export async function runMenu(
  history: History,
  io: MenuIO,
  initialDigit = "",
): Promise<MenuResult> {
  const presses: string[] = [];
  let digit = initialDigit;

  if (!digit) digit = await io.say(currentText(history), DEFAULT_ESCAPE);
  if (!digit) digit = await io.say(MENU_TEXT, DEFAULT_ESCAPE);
  if (!digit) digit = await io.waitForDigit(IDLE_TIMEOUT_MS);

  while (true) {
    if (digit) presses.push(digit);
    if (digit === "" || digit === "#") {
      await io.say("Auf Wiederhören.", "");
      return { presses };
    }
    switch (digit) {
      case "1":
        digit = await io.say(currentText(history), DEFAULT_ESCAPE);
        break;
      case "2":
        digit = await io.say(trendText(history), DEFAULT_ESCAPE);
        break;
      case "3":
        digit = await io.say(dayText(history), DEFAULT_ESCAPE);
        break;
      case "0":
        digit = await io.say(MENU_TEXT, DEFAULT_ESCAPE);
        break;
      default:
        digit = await io.say("Unbekannte Eingabe.", DEFAULT_ESCAPE);
    }
    if (!digit) digit = await io.waitForDigit(IDLE_TIMEOUT_MS);
  }
}

import type { DexcomReading } from "./dexcom.js";
import { dexcomTrendToGerman } from "./dexcom.js";

export function recommendationFor(latest: DexcomReading): string {
  const v = latest.mgdl;
  const t = dexcomTrendToGerman(latest.trend);
  if (v < 55) {
    return "Achtung, schwere Unterzuckerung. Sofort 20 g schnelle Kohlenhydrate. Nach 15 min erneut messen.";
  }
  if (v < 70) return "Unterzuckerung. 15 g Traubenzucker, 15 min warten.";
  if (v < 90 && (t === "fallend" || t === "stark fallend")) {
    return "Niedrig und fallend. 15 g schnelle Kohlenhydrate empfehlenswert.";
  }
  if (v > 300) return "Sehr hoch. Korrekturinsulin erwägen, Ketone prüfen, Wasser trinken.";
  if (v > 250) return "Hoch. Korrekturinsulin erwägen.";
  if (v > 180 && t === "stark steigend") return "Steigt schnell. Korrektur erwägen.";
  if (v > 180) return "Leicht erhöht. Im Auge behalten.";
  return "Wert im Zielbereich.";
}

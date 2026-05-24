import type { Reading, Trend } from "./types.js";

export function recommendation(reading: Reading, trend: Trend): string {
  const v = reading.mgdl;
  if (v < 55) {
    return (
      "Achtung, schwere Unterzuckerung. Sofort 20 Gramm schnelle Kohlenhydrate " +
      "einnehmen, etwa vier Plättchen Traubenzucker. Nach 15 Minuten erneut messen."
    );
  }
  if (v < 70) {
    return "Unterzuckerung. 15 Gramm Traubenzucker einnehmen und 15 Minuten abwarten, dann erneut messen.";
  }
  if (v < 90 && (trend === "fallend" || trend === "stark fallend")) {
    return "Der Wert ist niedrig und fällt weiter. 15 Gramm schnelle Kohlenhydrate empfehlenswert.";
  }
  if (v > 300) {
    return "Sehr hoher Wert. Korrekturinsulin nach Schema erwägen und Ketone prüfen. Ausreichend Wasser trinken.";
  }
  if (v > 250) return "Hoher Wert. Korrekturinsulin nach Schema erwägen.";
  if (v > 180 && trend === "stark steigend") return "Wert steigt schnell. Korrektur nach Schema erwägen.";
  if (v > 180) return "Leicht erhöht. Im Auge behalten.";
  return "Wert im Zielbereich.";
}

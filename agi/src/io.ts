export const DEFAULT_ESCAPE = "0123456789#*";

export interface MenuIO {
  /** Speaks text. Returns digit pressed (interrupting playback) or "" if none. */
  say(text: string, escapeDigits?: string): Promise<string>;
  /** Waits for a single digit. Returns digit or "" on timeout. */
  waitForDigit(timeoutMs?: number): Promise<string>;
}

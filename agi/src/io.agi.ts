import { say as agiSay } from "./tts.js";
import { waitForDigit as agiWait } from "./agi.js";
import { DEFAULT_ESCAPE, type MenuIO } from "./io.js";

export const agiIO: MenuIO = {
  say(text, escape = DEFAULT_ESCAPE) {
    return agiSay(text, escape);
  },
  waitForDigit(timeoutMs = 5000) {
    return agiWait(timeoutMs);
  },
};

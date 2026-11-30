/**
 * Reference adapter: ask a local Chubbyfish sidecar for a persona anchor.
 *
 * No dependencies. Opt-in: if the endpoint is unreachable, return "" and the
 * pet keeps its current behavior.
 */

import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

const DEFAULT_URL = "http://127.0.0.1:8765";
const DEFAULT_PERSONALITY = "chubby_ab";

export function defaultToken() {
  if (process.env.CHUBBYFISH_TOKEN) return process.env.CHUBBYFISH_TOKEN;
  const file = process.env.CHUBBYFISH_TOKEN_FILE
    || join(homedir(), ".dsh", "chubbyfish", "sidecar.token");
  try {
    return readFileSync(file, "utf8").trim();
  } catch {
    return "";
  }
}

export function textFeedback(text) {
  if (!text || text.length > 160 || text.trimStart().startsWith("【")) return 0;
  const positive = ["谢谢", "喜欢你", "厉害", "棒", "可爱", "辛苦", "乖", "聪明", "温柔", "好听"];
  const negative = ["不喜欢", "笨", "蠢", "滚", "烦", "讨厌", "闭嘴", "没用", "生气", "凶"];
  let p = 0;
  let n = 0;
  for (const word of positive) if (text.includes(word)) p += 1;
  for (const word of negative) if (text.includes(word)) n += 1;
  if (!p && !n) return 0;
  return Math.max(-1, Math.min(1, (p - n) / 2));
}

export function createPersonaAnchor({
  endpoint = process.env.CHUBBYFISH_ANCHOR_URL || DEFAULT_URL,
  personality = process.env.CHUBBYFISH_PERSONALITY || DEFAULT_PERSONALITY,
  token = defaultToken(),
  timeoutMs = 1500,
  fetchImpl = globalThis.fetch,
} = {}) {
  return async function fetchPersonaAnchor(petId, text) {
    if (typeof fetchImpl !== "function") return "";
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const payload = {
        session_id: "pet:" + petId,
        personality,
        text,
        context_summary: text,
        auto_feedback: true,
      };
      const score = textFeedback(text);
      if (score !== 0) payload.feedback = { text: score };
      const headers = { "content-type": "application/json" };
      if (token) headers.authorization = `Bearer ${token}`;
      const response = await fetchImpl(endpoint.replace(/\/+$/, "") + "/v1/decide", {
        method: "POST",
        headers,
        body: JSON.stringify(payload),
        signal: controller.signal,
      });
      if (!response.ok) return "";
      const data = await response.json();
      return typeof data.chat_directive === "string" ? data.chat_directive : "";
    } catch {
      return "";
    } finally {
      clearTimeout(timer);
    }
  };
}

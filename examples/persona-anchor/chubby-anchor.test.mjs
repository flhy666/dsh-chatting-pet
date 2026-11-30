import assert from "node:assert/strict";
import test from "node:test";
import { createPersonaAnchor, textFeedback } from "./chubby-anchor.mjs";

test("sentiment is weak, negated like stays negative, long prompts are neutral", () => {
  assert.ok(textFeedback("谢谢你，真聪明") > 0);
  assert.ok(textFeedback("我不喜欢被催") < 0);
  assert.equal(textFeedback("【你脑子里的记忆】你真聪明"), 0);
  assert.equal(textFeedback("很长" + "啊".repeat(200)), 0);
});

test("anchor returns chat_directive and sends token", async () => {
  const calls = [];
  const anchor = createPersonaAnchor({
    endpoint: "http://stub",
    personality: "chubby_warm",
    token: "secret",
    fetchImpl: async (url, options) => {
      calls.push({ url, body: JSON.parse(options.body), headers: options.headers });
      return { ok: true, json: async () => ({ chat_directive: "ANCHOR" }) };
    },
  });
  assert.equal(await anchor("main", "你好"), "ANCHOR");
  assert.equal(calls[0].url, "http://stub/v1/decide");
  assert.equal(calls[0].headers.authorization, "Bearer secret");
  assert.equal(calls[0].body.auto_feedback, true);
});

test("failure is fail-open", async () => {
  const anchor = createPersonaAnchor({
    fetchImpl: async () => {
      throw new Error("ECONNREFUSED");
    },
  });
  assert.equal(await anchor("main", "你好"), "");
});

# 可选：外部人格锚（Chubbyfish）

> 这是一份设计说明 + 参考实现，不改动 `dsh-chatting-pet` 的默认行为。目标：角色的「性格」不再由 `whisperPrompt` 和聊天记忆共同即兴决定，而是由外部模型算出姿态与状态，本插件只负责把它注入 system prompt。

## 为什么不是再写一段人设提示词

`whisperPrompt` 是静态文本，长对话里会被稀释；`memory.json` 存的是对话历史，不是人格参数。两者叠加的结果是：角色每轮都在重新解释自己，用户能感觉到「不像同一个人」。

我们把它拆成三层：

| 层 | 内容 | 谁负责 |
|---|---|---|
| 人格基线 θ | 审慎 / 委婉 / 追问 / 活跃 / 共情 | 外部模型，静态 |
| 关系状态 s | 信任 / 好感 / 耐心 / 疲劳 / 安全 / 投入 | 外部模型，随反馈更新 |
| 语言实现 | 具体措辞、语气、篇幅 | 本插件的 LLM |

## 理论来源

- **CAPS if–then 签名**（Mischel & Shoda）：人格是「情境 → 行为倾向」的稳定映射，不是形容词；
- **OCEAN → CF-5 投影**：五维基线来自大五人格，不自由发挥；
- **Russell 环形情绪模型**：情绪只改风格系数（温度、篇幅、直接度），不改人格；
- **OCC 评价结构 + ALMA/FAtiMA 指数衰减**：关系状态随反馈更新，有半衰期和硬边界；
- **状态空间 / OU 过程**：状态有回复力、有上限；模式切换用滞回，避免抖振。

外部模型每一步输出 8 个行为姿态上的概率分布，采样一个执行，并留下可复算的审计记录。

## 接口

`POST {endpoint}/v1/decide`

```json
{
  "session_id": "pet:main",
  "personality": "chubby_ab",
  "text": "你根本没用",
  "auto_feedback": true
}
```

返回（节选）：

```json
{
  "behavior": "set_boundary",
  "mode": "defensive",
  "states": { "safety": 0.31, "trust": 0.42 },
  "chat_directive": "【你是谁】小肥鱼\n【性格】…\n【这一轮】设边界/拒绝：…"
}
```

插件只需把 `chat_directive` 追加到原有 system prompt 后面：

```
system = composeSystemPrompt(...) + "\n\n" + chat_directive
```

失败即跳过，不改变原行为。

## 记忆

外部模型只存四类与人格一致性有关的事实：

- 边界（「不喜欢被催」）；
- 承诺（「答应帮你查资料」）；
- 冲突（「上次为这个吵过」）；
- 偏好（「喜欢先给结论」）。

召回按字面重合取 top-3，注入 `chat_directive` 的 `【相关记忆】`。普通闲聊仍由本插件的 `memory.json` 管理，两者不冲突。

## 实测

| 指标 | 结果 |
|---|---|
| 真实 LLM 与仿真 W 相关 | 0.507（纯 Prompt 0.405） |
| 自适应 `set_boundary` | 0.287 → 0.459 |
| 200 轮噪声下模式切换 | 1 次 |
| 遗忘半衰期拟合 | 10.0 / 10 轮 |
| 门控切换预警 AUC | 0.955 |

说明：Prompt 复现不出设计的 W（仿真 0.802 vs 真实 0.507），所以需要模型层。

## 接入方式

参考实现：`examples/persona-anchor/chubby-anchor.mjs`

环境变量：

| 变量 | 默认 | 说明 |
|---|---|---|
| `CHUBBYFISH_ANCHOR_URL` | `http://127.0.0.1:8765` | sidecar 地址 |
| `CHUBBYFISH_TOKEN` | 读 `~/.dsh/chubbyfish/sidecar.token` | Bearer token |
| `CHUBBYFISH_PERSONALITY` | `chubby_ab` | 人格 id |

最小接线（维护者同意后可加进 `src/host/index.ts`）：

```ts
const anchor = await fetchPersonaAnchor(petId, text);
const systemWithAnchor = anchor ? `${system}\n\n${anchor}` : system;
```

## 隐私与边界

- 只发 `127.0.0.1`，文本截断 500 字；
- 1.5s 超时，失败静默跳过；
- 不新增依赖、不新增素材；
- 外部服务的审计/记忆有自己的保留期与脱敏，不进入本插件的 `memory.json`。

## 限制

- 这是一个**锚定层**，不是完整人类仿真；
- 记忆是窄口径的四类事实，不是全文记忆；
- 姿态行有一拍延迟；
- 目前是参考实现 + 文档，没有改 `src/`；如维护者希望内置，我可以补一个 opt-in 的 host hook 与测试。

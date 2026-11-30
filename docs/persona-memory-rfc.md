# 人格锚 + 记忆激活：外部 sidecar 的完整架构

> 这是 #1 的后续设计 RFC。  
> **不改本仓库的 `src/`**，只描述一个可选的外部服务契约：本插件继续负责语言与交互，sidecar 负责「用什么姿态说」和「记住什么」。

## 1. 为什么要分成两条回路

长对话里角色会漂，通常不是语言能力问题，而是两件事混在一起：

- 人设由 `whisperPrompt` 和上下文即兴决定；
- 记忆是全量对话历史，没有“该不该记 / 此刻想不想得起”。

所以拆成两条互不修改的回路：

```
人格回路：θ 基线 + 关系状态 s + 情绪 e → 姿态概率
记忆回路：salience 入库 → ACT-R 激活 → 概率召回
```

召回只改变“它知道什么”，不改 `θ`、不改人设边界；人格波动也不篡改记忆事实。

## 2. 人格层

```
V(a) = base(scenario)
     + W·(θ−0.5)
     + W_state·(s−s*)
     + V·e
     + ΔW_mode

P(a) = softmax(V(a) / τ)
```

- 8 个姿态：`deliberate / terse / probe / soothe / banter / tool_report / set_boundary / handoff`；
- 6 个关系状态：`trust / rapport / patience / fatigue / safety / engagement`；
- 4 个模式：`normal / defensive / warm / withdrawn`，用滞回 + 冷却防抖；
- `policy_W` 与 `model_W` 分开：一个用于生成，一个用于审计/解释。

## 3. 记忆层

### 3.1 只存四类事实

边界、承诺、冲突、偏好。普通闲聊不进入长期记忆。

### 3.2 入库：salience 概率，不是随机丢

硬契约直接 STORE，不抽签：

- 显式“记住 / 别忘”；
- 边界；
- 承诺/约定。

软证据：

```
s = 0.40*explicit + 0.20*min(repeat/3,1) + 0.20*affect
  + 0.15*commit + 0.10*novelty - 0.30*trivial

p = floor + (ceil-floor) * sigmoid(steep*(s-mid))
```

默认 `floor=.02, ceil=.98, mid=.5, steep=8`。

**只抽一次 `roll`**，审计记录同一个值；`importance = max(旧重要性, 1+9*salience)`，但 **不** 把 `salience` 写进 ACT-R 的基础激活。

### 3.3 召回：ACT-R 激活

```
B = ln(Σ age^-d)
A = B + w_sem*relevance + w_imp*(importance-5)/5 + ε
P(recall) = sigmoid((A-τ)/scale)
```

- 低激活不删除，只是 latent；
- 每次真正召回，追加 `access_turns`，基础激活升高；
- 三级：working / archival / cold。

### 3.4 扩散激活

种子记忆被召回后，把激活临时传给共享词面/行为的邻居：

```
edge = Jaccard(tokens) / (1 + turn_gap/window)
a_{h+1}(v) = max_u [ a_h(u) * gain * hop_decay * edge / sqrt(deg(u)) ]
```

- 默认 2 跳 beam，`beam=8`，`hop_decay=.5`；
- 记录 `spread_path`（逐跳 from/to/edge）；
- 扩散只用于召回，不写回 access。

### 3.5 睡眠巩固

离线把共同激活的记忆合并成更高层事实；原始条目保留 `consolidated_into`，召回时减 penalty，不删除。

## 4. 与本插件的契约

本插件只需要在聊天 system prompt 后追加一个可选块：

```ts
const anchor = await fetchPersonaAnchor(petId, text);
const systemWithAnchor = anchor ? `${system}\n\n${anchor}` : system;
```

推荐环境变量：

| 变量 | 默认 | 说明 |
|---|---|---|
| `CHUBBYFISH_ANCHOR_URL` | `http://127.0.0.1:8765` | sidecar 地址 |
| `CHUBBYFISH_TOKEN` | 读 `~/.dsh/chubbyfish/sidecar.token` | Bearer |
| `CHUBBYFISH_PERSONALITY` | `chubby_ab` | 人格 id |

- 只发 `127.0.0.1`，文本最多 500 字；
- 1.5s 超时；失败静默跳过；
- 不新增依赖、不新增素材；
- sidecar 不可用时，本插件行为完全不变。

## 5. 审计与可复现

一次决策记录：

- `utilities / probs / sampled`；
- `appraisal`（OCC 中间变量）；
- `sequence`（两段式）；
- `memory_recall / memory_activation / spread_path`；
- `memory_admission`（salience / probability / roll / forced）；
- `alerts`（behavior_jump / rare_choice）；
- `prev_hash / hash`（审计链）。

外部服务的审计与记忆在自己的库中，不写入本插件的 `memory.json`。

## 6. 实测边界

- 真实 LLM 的 W 相关 0.507，仿真 0.802：**纯 Prompt 复现不出设计的映射**；
- 自适应 `set_boundary` 0.287→0.459；200 轮噪声下模式切换 1 次；
- CharacterEval 30 角色 pilot 接锚 17 / 基线 13，仅作守门，不是官方榜单；
- C 阶段真人双标仍缺第二个标注者。

所以这是**行为仿真/锚定层**，不是人类心理仿真；不声称拥有感受或意识。

## 7. 不做什么

- 不改本仓库默认行为；
- 不加配置项（先用环境变量 opt-in）；
- 不把整段记忆或提示词发到外部；
- 不承诺“越聊越像人”；
- 不在没有真人复核的情况下自动合并/删除记忆。

## 8. 后续可选项

如果维护者认可方向，可以再提一个小 PR：

- `src/host/persona-anchor.ts`：带超时、fail-open 的 HTTP 适配器；
- `chatWithPet` 里一行注入；
- 对应的单元测试（mock fetch）；
- 仍然默认关闭，环境变量开启。

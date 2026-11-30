# persona-anchor example

把本地 Chubbyfish sidecar 的姿态锚接进聊天 system prompt 的最小示例。

```bash
# 1) 启动 sidecar（默认 127.0.0.1:8765，token 在 ~/.dsh/chubbyfish/sidecar.token）
python -m service.app --port 8765

# 2) 跑示例测试（mock fetch，不需要 sidecar）
node --test chubby-anchor.test.mjs
```

接线位置（维护者同意后可内置到 `src/host/index.ts`）：

```ts
import { createPersonaAnchor } from "./persona-anchor.mjs";
const fetchPersonaAnchor = createPersonaAnchor();

const anchor = await fetchPersonaAnchor(petId, text);
const systemWithAnchor = anchor ? `${system}\n\n${anchor}` : system;
```

设计说明见 [`../../docs/persona-anchor.md`](../../docs/persona-anchor.md)。

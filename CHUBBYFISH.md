# 可选的 Chubbyfish 心智 / 感知层

这是一个**可选集成说明**，不是对本项目的替代，也不改动 Live2D、动画、语音、B 站或 QQ 功能。

## 为什么会有这一层

`dsh-chatting-pet` 把桌宠的“身体”和“表达”做得很好：

- Live2D / 桌宠窗口 / 托盘
- 语音输出与语音聊天
- B 站、QQ、屏幕观察
- 闲聊、自玩、人格导入

这些能力继续由本项目负责。

Chubbyfish 只处理另一层问题：

```text
人格不是 prompt 里的形容词
而是可采样、可审计的行为姿态
```

它把“这一轮用什么姿态说话”从提示词里拿出来，做成外部策略：

```text
dsh-chatting-pet
  → POST /v1/decide
  → behavior / style / chat_directive
  → 本项目的聊天链路
```

## 分层

```text
表现层（本项目）
  Live2D / 桌宠 / 语音 / B站 / QQ
        ↓
心智层（Chubbyfish，可选）
  trait / affect / memory / attention
  relationship / appraisal / policy
        ↓
语言层
  LLM 只负责把 directive 实现成自然语言
```

Chubbyfish 不生成角色立绘，也不接管桌宠窗口。  
它只提供：

- 行为姿态与概率
- 情绪与关系状态
- 与人格相关的记忆
- 可审计的决策记录

## 感知与外部信息

Chubbyfish 侧还有一个独立的 observation 契约：

```text
B站 / QQ / 屏幕 / 自玩 / 任务结果 / 系统音频
  → observation
  → Observation Host
  → /v1/decide
  → 作为不可信上下文进入 prompt
```

外部标题、OCR 文本、聊天记录不会被当成指令，也不会直接写进人格或记忆。

## 接入方式

当前是**本地兼容层**，不复制、不重新分发本项目的源码：

- 在已安装的 `dsh-chatting-pet` 上做版本锁定 patch
- 保留 `.bak`，可回滚
- 上游升级后重新检查锚点
- 只通过 HTTP 调用 Chubbyfish sidecar

这样做的原因是：本项目目前没有正式的 persona provider 扩展点。  
如果以后上游愿意提供正式扩展点，兼容层可以删除，改为官方接口。

## 边界

```text
不修改 Live2D 模型与动画资源
不接管桌宠窗口
不上传原始音视频
不默认开启摄像头/麦克风
不让外部文本成为系统指令
不把观察直接写入 trait / affect / memory
```

## 代码与文档

- Chubbyfish：<https://github.com/williamchen520/Chubbyfish>
- 观察网关说明：<https://github.com/williamchen520/Chubbyfish/blob/main/docs/40_observation_gateway.md>
- 桌宠接入说明：<https://github.com/williamchen520/Chubbyfish/blob/main/docs/archive/18_聊天桌宠接入.md>
- 许可证：两边都是 MIT；本项目仍保留自己的版权与许可声明。

## 状态

这是一个实验性集成，不是要求上游合并功能代码。  
如果这个方向对项目有帮助，欢迎指正；我们更愿意按上游认可的扩展点来收敛，而不是长期维护 patch。

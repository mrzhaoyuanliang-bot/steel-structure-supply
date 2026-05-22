# AI Context 更新节流

- 状态：已完成
- 日期：2026-05-15
- 负责人：Codex

## 目标

- 解释并收口前台控制台 `AI Context Updated` 快速刷屏问题。
- 降低滚动和停留时间带来的前端 state 更新频率。
- 保持行为上报和 AI 辅助上下文可用，不影响业务链路。

## 当前结论

- `context` 是前端 AI 辅助上下文，记录页面、滚动比例、停留时间和用户意图。
- 截图里的快速刷屏主要是浏览器控制台调试日志，不是每条都打到服务器。
- 服务端行为上报已有节流：滚动按档位上报，完整上下文约 15 秒一次。

## 涉及文件

- `src/providers/AIContextProvider.tsx`
- `src/hooks/useUserBehavior.ts`
- `src/hooks/useUserIntent.ts`
- `.sisyphus/INDEX.md`

## 已完成

- AI context 调试日志改为仅 `NEXT_PUBLIC_AI_CONTEXT_DEBUG=true` 时输出。
- 滚动写入 context 改为约 5% 粒度，避免滚动时连续 state 更新。
- 停留时间写入 context 改为 5 秒粒度，减少前端重复渲染。
- 用户意图更新改为合并已有 context，避免覆盖滚动、停留时间等字段。
- 已通过 `npm run type-check`。

## 下一步

- 发布后手机端打开首页，确认 Console 不再持续刷 `AI Context Updated`。
- 需要排查接口压力时，再看 Network 中 `/api/behavior` 的实际频率。

## 风险与禁止项

- 不修改收藏、价格、重量、税价和数据库字段。
- 不关闭行为上报，只降低前端调试输出和重复 state 更新。

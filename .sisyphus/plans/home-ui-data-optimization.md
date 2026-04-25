# 首页行情数据与 UI 状态优化

- 状态：`已完成`
- 日期：`2026-04-25`
- 负责人：`Codex`

## 目标

- 让首页在“今日无新报价”时明确展示最近有效快照，而不是误导成今日行情。
- 修正行情右侧空态、指数日期和移动端懒加载空白感。
- 修复首页数据接口中产品映射 SQL 字段不匹配导致的日志报错。

## 当前结论

- 首页报价数据可正常返回，但当前快照更新时间为 `2026-04-16`。
- 右侧行情接口有监控品种和最近快照，但今日涨跌均为 0，应作为“无异动”状态展示。
- 本次只调整首页展示和数据映射，不改价格公式、收藏 key、权重逻辑。

## 涉及文件

- `src/app/HomeClient.tsx`
- `src/app/(site)/page.tsx`
- `src/app/api/home/bootstrap/route.ts`
- `src/components/market/RightSidebarMarketPanel.tsx`
- `src/components/market/SxtIndexPanel.tsx`
- `src/components/Navbar.tsx`
- `.sisyphus/INDEX.md`

## 已完成

- 已确认旧 dev server 卡住，重启后真实首页可访问。
- 已确认站点设置上传图存在 404，需要由展示层 fallback 承接。
- 首页行情右侧改为“报价状态 / 最近快照”口径，今日无异动时不再显示监控品种 0。
- 指数基准日改为 `YYYY/MM/DD` 展示，不再把 ISO 字符串直接暴露在首页。
- 首页产品映射 SQL 移除不存在的 `title` 字段，避免接口日志报错。
- 导航 Logo 增加本地 fallback，站点设置图片缺失时回退到默认 Logo。
- 首页服务端站点设置读取移除进程级缓存，后台清空 Logo 后无需重启 dev server 即可生效。

## 下一步

- 手工在桌面宽屏再复核首页行情区与项目区排版；生产环境发布后复核 Logo 404 是否消失。

## 风险与禁止项

- 不改收藏 / collect key 生成逻辑。
- 不改价格、税价、不含税公式。
- 不改权重模块和任何理论重量公式。

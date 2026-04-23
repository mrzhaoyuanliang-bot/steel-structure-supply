# 合同链路手机端 UI 检查清单

- 状态：已完成
- 日期：2026-04-22

## 目标

- 为合同链路建立一份手机端 UI 检查清单，并按顺序完成检查与修正。
- 优先修复移动端缺少标题/返回入口、主操作难触达、表格与信息区挤压的问题。
- 不改合同价格、数量、收藏键、单据流转和数据库结构。

## 当前结论

- 合同列表、合同创建页、合同详情页、发货单创建页顶部标题区存在 `hidden md:flex`，手机端会直接丢失页面标题和返回入口。
- 合同列表当前只有桌面表格视图，手机端只能横向滚动，缺少可快速扫描的卡片列表。
- `ContractEditor` 有两组信息区在手机端使用 `grid-cols-2`，窄屏下字段会显得拥挤。

## 涉及文件

- `src/app/(site)/favorites/contracts/page.tsx`
- `src/app/(site)/favorites/contracts/create/page.tsx`
- `src/app/(site)/favorites/contracts/[id]/page.tsx`
- `src/app/(site)/favorites/delivery-orders/create/page.tsx`
- `src/components/favorites/ContractEditor.tsx`
- `.sisyphus/INDEX.md`
- `.sisyphus/plans/contract-mobile-ui-checklist.md`

## 已完成

- 建立合同链路手机端检查清单，并明确优先检查顺序。
- 合同列表页已补上手机端标题、返回入口，并增加移动卡片列表，避免只剩横向表格。
- 合同创建页、合同详情页、发货单创建页已补上手机端标题区和返回按钮。
- `ContractEditor` 顶部操作区已改为手机端纵向按钮流，合同头部和两组信息栅格已放宽为窄屏友好布局。
- 已扫过留货/装车/发货相关列表与详情页，现有手机端头部结构基本齐全，本轮未发现同等级阻塞问题。

## 下一步

- 结合真机或浏览器移动端模拟器，按“合同列表 -> 新建合同 -> 合同详情 -> 下一步到发货/留货”做一次手动回归。

## 风险与禁止项

- 不改合同/留货/装车/发货的业务口径与跳转规则。
- 不动收藏键、价格税务、Prisma 字段和收藏页行为。
- 本次聚焦手机端布局与交互可达性，不做大规模视觉重构。

# AGENTS.md — SteelXintong / 钢信通（AI 协作硬规则）

> 本文件用于约束 OpenCode / Claude Code / 任何 Agent 在本项目中的改动边界。
> 目标：**保证收藏 key 体系、定价逻辑、快照数据、登录鉴权、规格解析稳定不被破坏**。

---

## ✅ Agent 进入项目后的第一条工作流程（必须遵守）

1. **先读本文件**，再读：
   - `README.md`（如存在）
   - `prisma/schema.prisma`
   - `src/lib/pricing/*`（只读理解）
2. 任何改动前，**先列出将要修改的文件清单**（路径 + 修改目的）。
3. 改动必须 **最小 diff**（能改一行不改十行）。
4. 改完必须保证：
   - TypeScript 编译通过
   - 关键页面/接口不报错（首页快照、价格查询、详情页、收藏页、登录）

---

## 🚫 Absolutely Forbidden（绝对禁止）

### 1) 收藏 / Collect（最高优先级）

- **禁止改动** 收藏 key 生成逻辑、key 字段结构、key 的拼接规则
- **禁止改动** “单条收藏”交互（必须是单行收藏，不允许同型号批量收藏）
- **禁止** 任何让收藏从“单行”变成“按型号/按产品”聚合的行为

> 如果不得不改（例如修 bug），必须先输出“风险说明 + 回滚方案 + 影响范围”。

### 2) 定价公式 / 税点 / 下浮 / 利润（高风险）

- 禁止擅自改变：
  - 含税/不含税换算公式
  - `discountRate`、`profitWithTax`、`profitWithoutTax` 的含义与作用
  - `steelRound` / 行业取整规则
  - 任何 “加价/下浮/税点” 的顺序与计算链路

### 3) 规格解析与标准化（高风险）

- 禁止随意修改：
  - `normalizeSpec` / `parseSpecWT` / `parseWTAny` 等解析逻辑
  - C/Z 型钢等“型号-厚度”组合策略
- 如果要改，必须：
  - 同时提供“兼容旧搜索”的 fallback
  - 明确列出受影响产品类型

### 4) 数据库字段 / Prisma Model（高风险）

- 禁止擅自重命名字段（例如 `productId` 与 `product_id`）
- 禁止擅自改表结构、改约束、改主键/唯一键
- 任何 migration 变更必须先解释原因与影响

### 5) 登录 / Auth / JWT（高风险）

- 禁止改变登录态判断逻辑（例如未登录隐藏不含税价）
- 禁止改变 cookie / token 的存储方式、过期策略（除非明确指令）

---

## ⚠️ High-Risk Modules（额外谨慎模块清单）

这些模块修改必须“先列清单 + 解释影响 + 最小改动”：

- Favorites / Collect
  - `src/app/api/favorites/*`
  - `src/components/FavoriteButton*`
  - `src/hooks/useFavoriteBehavior*`
- Price snapshot / matrix / pricing
  - `src/lib/pricing/*`
  - `src/app/api/public/matrix/*`
  - `src/app/api/admin/*prices*` / `*snapshot*` / `*matrix*`
- Login / Auth / JWT
  - `src/lib/auth/*`
  - `src/app/login/*`
- Spec parse & normalization
  - `src/lib/pricing/unifiedSnapshot*`
  - `src/lib/productCatalog*`
- Product detail & query pages
  - `src/app/(site)/products/*`
  - `src/app/(site)/prices/*`
  - `src/app/(site)/favorites/*`

---

## ✅ Required Working Style（必须的工作方式）

- **先定位问题**：引用具体文件路径 + 行为描述 + 复现步骤
- **先提出方案**：A/B 两种方案（默认选风险最小的 A）
- **只改必要文件**：能不动就不动
- **输出验证清单**：告诉我改完我该怎么验证
- **不确定就停**：遇到不确定的业务规则，必须问，不允许“猜”

---

## ✅ Output Format（Agent 输出规范）

每次提交改动时必须输出：

1. 修改文件清单（带路径）
2. 每个文件修改点（1-3 行摘要）
3. 风险点（如果涉及高风险模块）
4. 验证步骤（我在浏览器/本地怎么验）

---

## 🧩 Project Context（项目关键事实，防止理解偏差）

- 系统目标：**厂家原始价 → 规则加价 → 统一快照/矩阵 → 前端直接展示**
- 收藏必须是 **单条精确定位**：宽度/厚度/材质/来源/仓库等组合定位一条数据
- 首页快照、详情页、价格查询页展示逻辑依赖“统一字段规范”
- 规格标准化的目的：收藏/比价/查询/详情/快照 **统一命中**
- 任何“看似更优雅的重构”，只要触碰 key / 定价 / 规格解析，都视为高风险

---

## ✅ If you are an Agent, confirm you understood（Agent 必须回复确认）

Agent 启动后必须先回复：

- 我已阅读 AGENTS.md
- 我不会改动收藏 key / 定价公式 / 规格解析 / Prisma 字段，除非你明确要求
- 我将采用最小 diff，并先列出修改文件清单

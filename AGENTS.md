# AGENTS.md

This file contains guidelines and commands for agentic coding agents working in this repository.

## Build, Lint, and Test Commands

### Core Development Commands

```bash
npm run dev          # Start development server with turbopack and SEO scheduler
npm run build        # Build for production with turbopack (no lint)
npm run start        # Start production server
npm run lint         # Run ESLint with auto-fix
npm run format       # Format code with Prettier
```

### Database and Testing

```bash
npm run test-db      # Test database connectivity
# Note: No formal test framework (Jest/Vitest) is configured
# Manual testing available at /test-quote endpoint
```

### Automation Scripts

```bash
npm run seo:auto      # Auto-update SEO metadata
npm run seo:schedule  # Schedule SEO updates
npm run news:update   # Auto-update news content
npm run news:schedule # Schedule news updates
npm run backup        # Git commit with timestamp
npm run zip          # Create project archive
```

## Code Style Guidelines

### TypeScript Configuration

- **Strict mode enabled** in tsconfig.json
- **ESLint**: Next.js + TypeScript recommended rules
- **Prettier**: 100 character line width, semicolons, double quotes, ES5 trailing commas

### Import Conventions

```typescript
// Use path aliases consistently
import { Component } from "@/components/ui/Component";
import { utility } from "@/lib/utility";
import { CustomType } from "@/types/common";

// Third-party imports first, then local imports
import React from "react";
import { NextRequest } from "next/server";
```

### Component Patterns

```typescript
"use client"; // For client components requiring interactivity

import { useState, useEffect } from "react";

export default function ComponentName() {
  const [state, setState] = useState<Type>(initialValue);

  useEffect(() => {
    // Side effects with proper dependency array
  }, [dependencies]);

  return (
    <div className="tailwind-classes">
      {/* JSX content */}
    </div>
  );
}
```

### API Route Patterns

```typescript
import { NextRequest, NextResponse } from "next/server";

export async function GET(request: NextRequest) {
  try {
    const data = await fetchData();
    return NextResponse.json({ ok: true, data });
  } catch (error) {
    return NextResponse.json({ ok: false, msg: error.message });
  }
}
```

### Naming Conventions

- **Components**: PascalCase (e.g., `Navbar.tsx`, `FavoriteButton.tsx`)
- **Functions/Variables**: camelCase (e.g., `useAuth`, `checkLogin`)
- **Constants**: UPPER_SNAKE_CASE for environment variables
- **Files**: kebab-case for utilities, PascalCase for components

### Error Handling

- Use try-catch blocks in async functions
- Return consistent error format: `{ ok: boolean, msg?: string }`
- Provide user-friendly error messages in Chinese
- Implement graceful fallbacks for API failures

### Database Patterns

- **ORM**: Prisma with MySQL
- **Models**: Follow Prisma schema conventions
- **Queries**: Use Prisma client with proper error handling
- **Migrations**: Use `npx prisma migrate dev`

### Styling Guidelines

- **CSS Framework**: Tailwind CSS v4
- **UI Library**: Radix UI components
- **Icons**: Lucide React
- **Animations**: Framer Motion
- **Responsive**: Mobile-first approach

## Project Structure

```
src/
├── app/                 # Next.js App Router
│   ├── (site)/         # Public pages
│   ├── admin/          # Admin dashboard
│   └── api/            # API routes
├── components/         # React components
├── lib/               # Business logic and services
├── hooks/             # Custom React hooks
├── types/             # TypeScript definitions
├── utils/             # Utility functions
└── data/              # Static data
```

## Development Workflow

1. **Before committing**: Run `npm run lint` and `npm run format`
2. **Type checking**: TypeScript strict mode enforced
3. **Database changes**: Use Prisma migrations
4. **API development**: Follow App Router conventions
5. **Component development**: Use "use client" directive for interactivity

## Technology Stack

- **Framework**: Next.js 16.0.1 with App Router
- **Language**: TypeScript 5.9.3 (strict mode)
- **Database**: MySQL with Prisma ORM 6.17.1
- **Styling**: Tailwind CSS 4.1.16
- **UI**: Radix UI, Lucide React
- **Authentication**: JWT with bcryptjs
- **File Storage**: Local filesystem (`/public/uploads`), no OSS
- **PWA**: next-pwa

## Special Considerations

- **SEO**: Automated SEO updates and scheduling
- **Content**: Automated news content updates
- **Performance**: Turbopack for faster builds
- **PWA**: Progressive Web App capabilities
- **Internationalization**: Chinese language support
- **File Uploads**: Local filesystem uploads (no OSS). Do not switch to OSS. Ensure `public/uploads` is persisted/synced on production servers.

## Testing Notes

- No formal test framework configured
- Use `npm run test-db` for database connectivity testing
- Manual testing endpoints available (e.g., `/test-quote`)
- Consider implementing Jest/Vitest for comprehensive testing

## Code Quality

- ESLint rules allow `@typescript-eslint/no-explicit-any` and `@typescript-eslint/no-unused-vars`
- React hooks dependency warnings set to "warn" level
- Prettier enforces consistent formatting
- TypeScript strict mode catches type errors early

---

## 🔒 SteelXintong Project Hard Rules (Must Follow)

### ❗ Absolutely Forbidden

- DO NOT modify the favorite / collect key system or its generation logic
- DO NOT add or scatter new theoretical weight formulas outside the unified weight module
- DO NOT change or remove the "favorites" UX/behavior (single-row favorite only)
- DO NOT rename database fields or Prisma models without explicit instruction
- DO NOT change pricing formulas or tax logic unless explicitly requested
- DO NOT refactor core logic "for cleanliness" without permission

### ⚠️ High-Risk Modules (Extra Caution)

- Favorites / Collect related hooks, APIs, and database tables
- Price snapshot, price matrix, and pricing calculation logic
- Login / Auth / JWT related code
- Product spec parsing and normalization logic

### ✅ Required Working Style

- Prefer minimal diff changes
- When optimizing or adding features, do not break existing functionality
- Data table change flow: you add Prisma changes, provide manual SQL DDL for me to run; after I run it, I will do `npx prisma generate` and restart
- If multiple files are involved, list files BEFORE making changes
- Ask for confirmation if a change may affect data consistency or favorites keys
- All changes must pass TypeScript type checking
- If unsure, STOP and ask instead of guessing

### 🧭 Opportunistic Improvement Boundaries

> 允许发现，鼓励建议；直接修改必须和当前问题同链路、同风险域。

- AI 可以主动发现隐藏错误、不合理交互和潜在风险，但不能把无关优化混进当前任务。
- 当前任务内的问题可以直接修：必须属于同一功能、同一用户操作路径、同一业务链路或同一风险域。
- P0/P1 问题可以直接修：会导致运行时报错、数据错误、当前流程无法继续、保存/删除/支付等关键操作失败。
- P2 问题先说明再改：影响体验、边界状态或相邻流程，但不阻塞当前任务时，先用一句话说明影响并等待确认。
- P3 问题只记录建议：代码清理、抽象复用、风格统一、轻微视觉优化，不在当前任务里顺手改。
- 公共组件和高风险模块默认只建议不顺手改；如确需修改，必须先说明原因、影响范围和验证方式。
- “只改用户本次明确指出的问题”优先级高于代码清理、抽象复用和视觉优化。

### ✅ Accepted Feature Protection (Default Do Not Touch)

> 已确认稳定的功能默认冻结；除非用户明确点名要求修改，否则不要改实现、口径、交互或数据结构。

- 未经明确点名，不得修改保护功能相关代码、API、数据库字段、UI 行为和业务口径。
- 如果当前问题疑似影响保护功能，先说明会碰到的范围、风险和验证方式，再等待确认。
- P0/P1 运行错误可以提出修复建议；真正改动前仍需说明会触达的保护边界。
- 禁止把保护功能混进无关优化、抽象复用、样式统一或“顺手清理”里。

#### 当前保护功能

| 功能 | 保护范围 | 禁止改动点 |
| --- | --- | --- |
| 合同链路功能 | 合同、留货、库存、装车、发货、结算、收款、开票、进货、应付、付款、收票、利润节点及链路看板/入口/状态点亮逻辑 | 不改链路节点顺序、状态判断、金额聚合、单据跳转、生成入口、删除/撤销限制、合同关联关系和移动端/桌面端已验收交互 |
| 钢材理论重量计算 | `src/lib/steelWeight.ts`、`src/lib/steelWeightFormula.ts`、`src/lib/steelWeightCatalog.ts`、`src/lib/weightCalc.ts` 兼容 wrapper、重量计算页面和引用统一重量结果的展示 | 不新增分散公式，不改公式常量，不改型钢/H 型钢查表数据口径，不改单位换算和返回结构，不把重量渲染回收藏页 |

### ⚖️ Unified Weight Module Rules

- All future theoretical weight and piece-weight changes must go through `src/lib/steelWeight.ts`
- Pure formulas must only live in `src/lib/steelWeightFormula.ts`
- Table-driven weight data must only live in `src/lib/steelWeightCatalog.ts`
- `src/lib/weightCalc.ts` is a compatibility wrapper only; do not add new business formulas there
- Pages, components, and API routes must not each calculate weight separately; they should only call the unified weight module and render the returned result
- Do not reintroduce direct formulas such as `0.02466`, `0.0157`, `0.00617`, or `0.00785` inside pages or API routes
- Keep weight display units consistent with the unified return structure from `steelWeight.ts`; avoid ad hoc `kg/m` and `kg/支` conversions in UI code
- H 型钢 weight data must be maintained only in `src/lib/steelWeightCatalog.ts`; when catalog data is missing, return the existing pending result instead of guessing
- 收藏页当前不展示重量；后续统一口径时也不要自行把重量渲染回收藏页

### 🌿 Branch Protection Rules (Must Follow)

- `main` branch is read-only for coding agents: no file edits, no commits, no direct push
- Any code change, optimization, or refactor may be done on any non-`main` branch
- Before any write action, check current branch:
  - If current branch is `main`, stop immediately
  - Remind user to switch to a non-`main` branch
  - Refuse to modify code until branch is switched

---

## 📋 Development Progress Tracking

### 文档系统结构

```
.sisyphus/
├── INDEX.md                    # 总索引，只保留导航/状态/下一步
├── business-model.md           # 长期稳定业务背景
├── templates/
│   ├── feature-plan.md         # 功能摘要模板
│   └── notes.md                # 可选排障记录模板
└── plans/
    ├── feature-a.md            # 单功能摘要，不写流水账
    └── feature-b.md
```

### 文档写法规则

- `INDEX.md` 只写索引、状态、最后更新、当前下一步，不写长篇过程
- `plans/*.md` 统一写成摘要版，默认控制在 200 行内，优先保持 40-80 行
- 功能文档固定结构：
  - 目标
  - 当前结论
  - 涉及文件
  - 已完成
  - 下一步
  - 风险与禁止项
- 如确实需要保留排障过程，单独写到 `notes.md` 或同名附属 notes，默认续开发时不主动读取
- 已完成功能保留最终结论，不持续追加聊天式修复过程
- 研究类文档与开发类文档分开索引，避免“继续开发”时误读研究材料

### 自动化规则 (写入代码)

| 时机           | 操作                                                    |
| -------------- | ------------------------------------------------------- |
| **新功能开始** | 基于 `templates/feature-plan.md` 创建 `plans/功能名.md` |
| **开发中**     | 只更新摘要结论、涉及文件、下一步、风险                  |
| **需要排障**   | 另写 `templates/notes.md` 对应的 notes 文件             |
| **开发完成**   | 将功能文件压缩成最终摘要，并同步 `INDEX.md`             |
| **换窗口继续** | 先读 `INDEX.md`，再按需读当前功能文件                   |

### 文档执行清单 (必须落实)

- 新功能开始时，必须直接复制 `templates/feature-plan.md` 创建 `plans/功能名.md`
- 功能状态一旦变化，必须同步更新 `.sisyphus/INDEX.md`
- `plans/*.md` 只保留摘要结论，不得回退成聊天式开发流水账
- 排障过程必须单独写到 notes，不得堆进功能摘要正文
- 功能完成后必须压缩为最终结论版，再继续下一个功能

### 继续开发

换窗口后直接说"继续开发"，我会：

1. 读取 `AGENTS.md` 了解稳定约束
2. 读取 `.sisyphus/INDEX.md` 获取当前入口
3. 只打开当前功能文档；若被明确卡住，再按需读 notes 或研究文档

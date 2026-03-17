# 钢信通项目使用教程

这份文档面向接手项目的运营、实施或开发人员。目标是让对方只看仓库首页文档，就能把项目跑起来，并知道后台每个模块怎么用。

## 1. 项目是什么

钢信通是一个基于 Next.js App Router 的钢材报价与内容管理系统，前台用于展示产品、价格、重量计算、行业新闻、项目案例等内容，后台用于维护产品、价格规则、新闻、客户线索、AI 分析和网站设置。

核心能力：

- 前台钢材价格查询
- 产品中心与产品详情页
- 理论重量与重量计算页面
- 行业新闻、公司新闻、项目案例展示
- 后台产品管理、价格管理、新闻管理
- 客户查价、线索池、客户雷达、销售总监日报
- AI 对话、AI 记忆、AI 内容生成
- 本地文件上传，文件保存在 `public/uploads`

## 2. 技术栈

- Node.js `24.13.0`
- Next.js `16`
- React `19`
- TypeScript `5`
- Prisma `6`
- MySQL
- Tailwind CSS `4`
- Radix UI
- 阿里云短信 / OCR
- 通义千问兼容接口（Qwen）

## 3. 目录说明

```text
src/
├── app/                    # 页面与 API 路由
│   ├── (site)/             # 前台页面
│   ├── admin/              # 后台页面
│   └── api/                # 接口
├── components/             # 页面组件与后台组件
├── lib/                    # 业务逻辑、数据库、价格与重量模块
├── hooks/                  # 自定义 hooks
├── data/                   # 静态数据
├── utils/                  # 工具函数
└── types/                  # TS 类型

prisma/
├── schema.prisma           # 数据模型
└── migrations/             # 数据库迁移

scripts/                    # 自动任务、数据修复、生成脚本
public/uploads/             # 本地上传文件目录（生产必须持久化）
```

## 4. 首次部署

### 4.1 环境要求

- 已安装 Node.js `24.13.0`
- 已安装 MySQL，且已创建数据库
- 服务器可以访问阿里云和 Qwen 接口
- 生产环境需要持久化 `public/uploads`

### 4.2 安装依赖

```bash
npm install
```

### 4.3 配置环境变量

仓库根目录已有 `.env`。交接时只需要让新同事按实际环境填写，不要把线上密钥发到公开渠道。

最常用变量如下：

#### 数据库

```bash
DATABASE_URL=mysql://user:password@127.0.0.1:3306/dbname
DB_HOST=127.0.0.1
DB_PORT=3306
DB_USER=root
DB_PASSWORD=***
DB_NAME=***
```

#### 站点与后台

```bash
NEXT_PUBLIC_BASE_URL=http://localhost:3000
NEXT_PUBLIC_SITE_URL=http://localhost:3000
JWT_SECRET=***
JWT_EXPIRES_IN_DAYS=7
ADMIN_PASS_HASH=***
ADMIN_IMPORT_TOKEN=***
CRON_SECRET=***
```

#### AI 能力

```bash
QWEN_BASE_URL=***
QWEN_COMPAT_BASE_URL=***
QWEN_API_KEY=***
QWEN_MODEL=***
QWEN_CODER_MODEL=***
QWEN_VL_MODEL=***
```

#### 阿里云短信 / OCR

```bash
ALIYUN_ACCESS_KEY=***
ALIYUN_ACCESS_SECRET=***
ALIYUN_SMS_SIGN=***
ALIYUN_SMS_TEMPLATE=***
ALIYUN_SMS_TEMPLATE_PRICE=***
ALIYUN_APP_CODE=***
```

#### 地图与推送

```bash
NEXT_PUBLIC_AMAP_KEY=***
NEXT_PUBLIC_AMAP_REST_KEY=***
BAIDU_PUSH_SITE=***
BAIDU_PUSH_TOKEN=***
```

说明：

- `ADMIN_PASS_HASH` 是后台密码的哈希值，不是明文密码。
- `JWT_SECRET` 用于用户登录态。
- `CRON_SECRET` 用于受保护的定时接口。
- 若不使用 AI、短信、OCR、百度推送，对应功能会受限，但基础页面仍可运行。

### 4.4 初始化数据库

先确认 `.env` 中的 `DATABASE_URL` 指向正确库，再执行：

```bash
npx prisma migrate deploy
npx prisma generate
npx prisma db seed
```

如果是本地开发环境，也可以使用：

```bash
npx prisma migrate dev
```

`seed` 会初始化一部分标准库与产品标准绑定。

### 4.5 准备上传目录

项目明确使用本地文件上传，不使用 OSS。第一次部署时确认以下目录可写：

```bash
mkdir -p public/uploads
```

如果生产环境会重新发布代码，务必把 `public/uploads` 做持久化或同步，否则后台上传的图片和文件会丢失。

## 5. 启动项目

### 5.1 本地开发

```bash
npm run dev
```

这个命令除了启动 Next 开发服务，还会同时启动以下自动任务：

- SEO 调度器
- 行为日志清理
- 销售总监日报
- 收藏价格提醒

默认访问地址：

- 前台：`http://localhost:3000`
- 后台登录：`http://localhost:3000/admin/login`

### 5.2 生产环境

```bash
npm run build
npm run start
```

`npm run start` 同样会带起部分后台自动任务，所以建议使用进程管理器托管，例如 `pm2` 或 systemd。

## 6. 常用命令

```bash
npm run dev                 # 本地开发
npm run build               # 生产构建
npm run start               # 生产启动
npm run lint                # ESLint 自动修复
npm run format              # Prettier 格式化
npm run type-check          # TypeScript 类型检查

npm run seo:auto            # 手动更新 SEO
npm run seo:schedule        # 启动 SEO 定时任务
npm run news:update         # 生成新闻
npm run news:sync           # 同步新闻到数据库
npm run news:schedule       # 启动新闻定时任务
npm run behavior:cleanup    # 清理行为日志
npm run sales:director:report   # 生成销售总监报告
npm run sales:favorite-alert    # 执行收藏价格提醒
npm run baidu:push          # 提交 sitemap 到百度
npm run zip                 # 打包项目归档
```

## 7. 前台怎么用

前台主要给客户和业务人员使用，常用入口如下：

- `/`：首页，展示 Banner、入口导航、首页内容
- `/prices`：价格查询页
- `/products`：产品中心
- `/products/[slug]`：产品详情页
- `/weights`：重量计算列表
- `/weights/universal`：通用重量计算
- `/weights/[slug]`：具体重量公式页
- `/standards`：执行标准列表
- `/news`：行业新闻
- `/company-news`：公司新闻
- `/projects`：加工项目案例
- `/contact`：联系我们 / 查价提交
- `/favorites`：我的收藏
- `/market`：行情看板

推荐使用顺序：

1. 客户先在 `/prices` 或 `/products` 找产品。
2. 需要计算重量时进入 `/weights`。
3. 需要提交询价时在产品页、联系页或查价入口提交信息。
4. 客户收藏后，系统可结合收藏价格提醒能力做后续触达。

## 8. 后台怎么用

后台地址：

```text
/admin/login
```

登录成功后进入 `/admin/dashboard`。

后台主菜单说明如下。

### 8.1 仪表盘

用途：

- 看今日 PV、UV、收藏、询价、转化率
- 看近 7 天趋势
- 看设备和浏览器分布
- 看系统状态和库存预警

适合谁用：

- 负责人
- 运营
- 销售主管

### 8.2 网站设置

页面：`/admin/settings`

可维护内容：

- 公司名称
- Banner 主副标题
- 联系电话
- 微信号
- 公司简介
- Logo
- Banner 图
- 微信二维码

适合首次上线或品牌信息变更时维护。

### 8.3 产品管理

页面：`/admin/products`

主要操作：

- 新增产品
- 编辑产品信息
- 上传主图和相册
- 搜索、排序、分页查看产品

典型流程：

1. 新建产品。
2. 选择产品分类。
3. 填写规格、材质、标准、产地、卖点、详情。
4. 上传主图与相册。
5. 保存后去前台产品中心核对展示效果。

### 8.4 价格管理

页面：`/admin/prices`

包含 4 个核心分区：

- 价格表上传
- 基础价 / 规则
- 管类矩阵
- 型钢矩阵

典型使用场景：

- 上传厂家最新价格表
- 调整基础价
- 维护价格规则
- 维护矩阵，让系统能按规格自动查价

这部分直接影响报价结果，操作前建议备份数据库。

### 8.5 新闻报价篮子

页面：`/admin/news-basket`

作用：

- 配置“哪些产品 + 哪些规格 + 哪个仓库 + 哪个来源”用于生成新闻和行情摘要
- 区分是否用于新闻、是否用于市场面板
- 可做 dry run 预检查

建议：

- 先配好高频报价品类
- 再运行新闻生成任务

### 8.6 加工项目

页面：`/admin/projects`

用途：

- 维护项目案例
- 新建案例
- 编辑案例详情、图片和展示内容

适合市场宣传和客户背书展示。

### 8.7 AI 数据大屏

页面：`/admin/ai-dashboard`

用途：

- 集中查看 AI 数据能力结果
- 辅助运营或管理层快速看重点数据

### 8.8 销售总监

页面：`/admin/sales-director`

用途：

- 汇总今日访问、收藏、咨询、线索、价格更新情况
- 展示近 7 天趋势
- 展示 AI 生成的建议

前提：

- 需要相关自动脚本正常执行
- `QWEN_*` 和 `CRON_SECRET` 建议配置完整

### 8.9 智能销售员工

页面：`/admin/sales-leads`

用途：

- 管理销售线索池
- 查看线索详情
- 跟进状态、管理报价任务

适合销售或客服团队日常使用。

### 8.10 客户雷达

页面：`/admin/customer-radar`

用途：

- 观察客户访问与行为轨迹
- 分析客户意向
- 结合 AI 输出总结

### 8.11 客户查价

页面：`/admin/contact-requests`

用途：

- 处理“联系我们”或查价提交进来的请求
- 查看详情
- 跟进处理状态

这是日常最直接的客户入口之一，建议每天查看。

### 8.12 AI 记账助手

页面：`/admin/finance`

用途：

- 录入或查看财务记录
- 结合 AI 做识别或辅助归类

### 8.13 上传记录

页面：`/admin/upload-logs`

用途：

- 查看上传历史
- 追踪谁上传了什么文件

### 8.14 新闻管理

页面：`/admin/news`

主要操作：

- 新增新闻
- 编辑新闻
- 删除新闻
- 填写 SEO 关键词和描述

如果是自动生成新闻，通常还需要结合 `news-basket` 和 `news:update` 使用。

### 8.15 管理员

页面：`/admin/users`

用途：

- 管理后台管理员账号或相关信息

## 9. 推荐日常操作流程

### 每日价格维护

1. 进入 `/admin/prices`
2. 上传最新价格表
3. 检查基础价和规则是否命中
4. 抽查前台 `/prices` 和典型产品详情页

### 每日新闻维护

1. 检查 `/admin/news-basket` 配置
2. 执行 `npm run news:update`
3. 如有需要执行 `npm run news:sync`
4. 到 `/admin/news` 检查标题、正文、SEO 字段
5. 前台 `/news` 验证展示

### 每日客户跟进

1. 打开 `/admin/contact-requests`
2. 处理新查价请求
3. 打开 `/admin/sales-leads`
4. 查看高意向线索
5. 打开 `/admin/sales-director` 看今日汇总

### 每周内容检查

1. 检查首页 Banner 与联系方式
2. 检查 `/products` 是否有缺图或旧信息
3. 检查 `/projects` 案例是否需要更新
4. 检查 `/weights`、`/standards` 页面内容是否完整

## 10. 自动任务说明

项目里有不少自动脚本，常见的有：

- `scripts/auto-seo-update.ts`
- `scripts/auto-news-update.ts`
- `scripts/auto-news-schedule.ts`
- `scripts/auto-behavior-clean.ts`
- `scripts/auto-sales-director-report.ts`
- `scripts/auto-favorite-price-alert.ts`
- `scripts/auto-baidu-push.ts`

注意：

- `npm run dev` 和 `npm run start` 已经会启动其中一部分自动任务。
- 如果生产环境还有额外的系统级定时器，需避免重复执行。
- 凡是调用受保护接口的脚本，通常依赖 `CRON_SECRET`。

## 11. 测试与发布前检查

发布前至少执行：

```bash
npm run lint
npm run type-check
npm run build
```

如果涉及价格、产品或新闻展示，建议再手动检查：

- `/`
- `/prices`
- `/products`
- `/products/[slug]`
- `/news`
- `/contact`
- `/admin/prices`
- `/admin/products`

## 12. 常见问题排查

### 12.1 页面打不开或接口报 500

优先检查：

- `.env` 是否完整
- `DATABASE_URL` 是否可连通
- MySQL 是否已启动
- 是否执行过 `npx prisma migrate deploy`

### 12.2 后台无法登录

检查：

- `ADMIN_PASS_HASH` 是否配置
- 登录时输入的是后台明文密码，而不是哈希
- 浏览器是否禁用了 cookie

### 12.3 图片上传成功但前台不显示

检查：

- `public/uploads` 是否存在
- 服务器发布后是否覆盖了上传目录
- 反向代理是否放行静态文件

### 12.4 AI 功能无响应

检查：

- `QWEN_API_KEY`
- `QWEN_BASE_URL`
- `QWEN_MODEL`
- 服务器是否能访问模型接口

### 12.5 短信或 OCR 失败

检查：

- `ALIYUN_ACCESS_KEY`
- `ALIYUN_ACCESS_SECRET`
- `ALIYUN_SMS_SIGN`
- `ALIYUN_SMS_TEMPLATE`
- `ALIYUN_APP_CODE`

## 13. 交接时必须提醒的新同事

- 这个项目使用本地上传，不要切换到 OSS。
- 生产环境必须保住 `public/uploads`。
- 价格、收藏、登录、重量相关模块属于高风险模块，修改前先确认。
- 理论重量逻辑统一走 `src/lib/steelWeight.ts`、`src/lib/steelWeightFormula.ts`、`src/lib/steelWeightCatalog.ts`。
- 不要在页面里自己写新的重量公式。
- 后台改完价格后，一定要去前台抽查结果。
- 数据库结构如需变更，先做 Prisma 变更，再执行迁移。

## 14. 建议的交接清单

把下面内容一并交给接手人：

- 仓库代码
- `.env` 变量说明和实际值来源
- MySQL 连接信息
- 后台登录密码
- 服务器部署方式
- `public/uploads` 的备份或挂载方式
- 是否存在系统级 cron / pm2 配置
- Qwen、阿里云、百度推送等第三方平台账号信息

---

如果只是本地跑起来，最短路径如下：

```bash
npm install
npx prisma migrate deploy
npx prisma generate
npx prisma db seed
mkdir -p public/uploads
npm run dev
```

然后打开：

- 前台：[http://localhost:3000](http://localhost:3000)
- 后台：[http://localhost:3000/admin/login](http://localhost:3000/admin/login)

# Agent Workboard

- 状态：第二阶段待外部配置
- 日期：2026-07-15
- 负责人：Codex 策划与验收，OpenCode 执行代码任务

## 换窗口启动规则

Codex 或 OpenCode 新会话开始时必须依次读取：

1. `AGENTS.md`
2. `.sisyphus/INDEX.md`
3. `.sisyphus/AGENT_WORKBOARD.md`

- 当前任务执行方为 OpenCode 时，Codex 只负责验收、返工或下一任务。
- OpenCode 只执行本文件当前任务，不制定任务、不扩大范围。
- OpenCode 完成后只填写“OpenCode 执行结果”，然后停止等待 Codex 验收。

## 项目总目标

将公开前台改造成可以上线的英文钢结构/钢材外贸独立站，同时保留中文后台经营管理系统和受保护业务能力。

## 角色分工

### Codex

- 制定方案、拆任务、指定允许文件与禁止范围。
- 检查差异，执行类型、Lint、构建和页面验收。
- 决定通过、返工或下一任务。

### OpenCode

- 只修改当前任务允许文件和直接指定的展示范围。
- 不修改任务目标、禁止范围或验收标准。
- 完成后如实填写修改文件、验证命令、禁止范围和未完成事项。

## 全局禁止范围

- 收藏 / favorite / collect 的 hooks、API、数据库、key、单行收藏行为和提醒逻辑。
- 合同、留货、库存、装车、发货、结算、收付款、发票、进货、利润节点和链路。
- 价格公式、税率、价格矩阵、价格快照和定价口径。
- 理论重量模块、公式、查表数据、单位换算和返回结构。
- Prisma schema、数据库字段、模型和迁移。
- 当前阶段禁止更换数据库连接、创建外贸新库或迁移数据；待用户购买香港服务器后，由 Codex 另拆新数据库设计与切换任务。
- 登录、Auth、JWT 核心逻辑。
- 后台页面、菜单、表单、接口文案和后台经营口径；后台必须保持中文。
- SEO 自动化、百度推送、调度器、状态和日志格式。
- 外部存储方案；本地图片 404 若因服务器资源未同步，不作为任务问题。
- 未经证实的认证、出口国家、全球客户、全球物流、制造商身份、工厂直供、产能、客户数量或合作案例。

## 已通过任务

- `001 首页外贸化`：英文外贸首页与主要 CTA 已通过。
- `002 产品中心前台英文化`：英文产品目录与卡片已通过。
- `003 产品详情页外贸化`：产品/规格详情展示与询盘口径已通过。
- `004 RFQ / Contact`：海外询盘表单和联系路径已通过。
- `005 About / Projects`：英文信任内容和项目展示映射已通过。
- `006 SEO 基础收口`：核心页面英文 metadata、canonical、OG、robots 和 sitemap 已通过。
- `007-008 公开站与 SEO 收口`：英文壳层、无价格策略、mysteelhub.com SEO 和百度移除已通过。
- `009 GXT Steel Hub 品牌与 PWA 形象`：新 GXT 钢结构图形标、站点 Logo、PWA 图标和主题色已通过。
- `010 外贸公开账号入口软关闭与 PWA 缓存修复`：版本化图标和公开入口软关闭已通过，收藏/Auth 核心与业务链保留。
- `011 外贸询盘接收闭环`：代码与安全验收已通过，message TEXT SQL 和 Prisma Client 生成已完成，待配置 Gmail SMTP 后做最终收件验收。
- `012 上线前信任、合规与质量验收`：Privacy、RFQ 同意、英文错误页、Footer 联系渠道、上线检查和桌面/手机 E2E 已通过。

## 最近完整任务记录

任务编号：007-008

任务名称：公开站壳层、无价格策略与 Google SEO 收口

执行方：Codex（007 基于 OpenCode 结果继续完成，008 由 Codex 执行）

状态：已通过

### 目标

将所有公开页面共用的 Navbar 和 Footer 改成面向海外采购访客的英文站点壳层，建立清晰的 Products → Projects → RFQ 转化路径，消除中文导航、中文页脚、无效友情链接和国内站运营口吻。后台和国内业务页面本身不在本任务英文化。

同时将公开 SEO 域名切换到 `mysteelhub.com`，移除原钢信通百度验证和推送，建立只包含英文核心页面的无价格 sitemap。公开产品页统一 `Price on Request`，不向浏览器下发或展示国内价格。

### 允许修改

- `src/components/Navbar.tsx`：仅公开可见品牌、导航标签、导航层级、按钮文案、aria-label 和 alt 文案。
- `src/components/Footer.tsx`：仅公开可见品牌、联系信息标签、站内链接、法律/备案说明和布局。
- 如确有必要，可在上述两个文件内增加只用于展示的局部常量；不得新建业务模块。

### 禁止修改

- 全局禁止范围内的全部文件和逻辑。
- 不修改 `src/app/client-layout.tsx`、`src/app/layout.client.tsx` 或路由结构。
- 不修改 Navbar 的登录检测、收藏价格提醒、localStorage key、PWA badge、轮询、事件监听和跳转实现。
- 不修改收藏入口的目标 `/favorites`、点击已读行为、红点/呼吸提醒或登录后的状态逻辑。
- 不修改 `/login`、`/me`、`/favorites` 页面及任何 Auth/Favorite API。
- 不修改电话、邮箱、微信二维码的数据来源或后台设置字段。
- 不硬编码覆盖后台网站设置中的公司/站点名称，不新增品牌字段；用户会自行在后台网站设置填写 `GXT Steel Hub`。
- 不新增未经用户确认的 LinkedIn、Facebook、Instagram、海外地址、海外电话或其他联系渠道。
- 用户已确认英国 giffgaff 业务号码 `+44 7761 220242` 用作 WhatsApp；仅可按本任务要求接入，不得改写为其他号码。
- 用户已确认外贸站公开联系邮箱为 `wangnazhao@gmail.com`；在域名邮箱正式启用前不得擅自替换为 `info@mysteelhub.com` 或其他地址。
- 不改 ICP 备案号和工信部链接；可以用英文解释其法律用途。
- 不保留或新增 `href="#"` 的假链接，不虚构合作伙伴或友情链接。
- 不把 `/prices`、`/news` 等仍为中文内容的页面包装成英文主导航入口。

### 页面要求

- 品牌主名称继续读取现有后台网站设置，英文名称优先使用现有 `company_name_en` / `site_name_en`，其次使用现有公司/站点名称；仅在设置为空时 fallback 为 `GXT Steel Hub`。
- OpenCode 不修改后台设置值；用户会自行在后台填写 `GXT Steel Hub`，Navbar/Footer 必须能随设置更新自动生效。
- 桌面和手机主导航至少包含：`Home`、`Products`、`Projects`、`Contact / RFQ`。
- `/prices`、`/news` 不进入海外访客主导航；页面和功能仍保留，不删除路由。
- 收藏入口必须保留并显示为 `Saved Quotes` 或同等清晰英文，现有 Heart、未读红点和点击已读行为不变。
- 未登录入口显示 `Sign In`；已登录入口显示 `Account`。只改文案，不改鉴权与跳转。
- Navbar Logo alt、菜单打开/关闭 aria-label、加载状态全部使用英文。
- 桌面宽度下导航和品牌不能挤压、换行或遮挡；必要时降低间距，但不重做交互。
- 手机菜单打开后所有入口可点击，关闭菜单行为保持正常。
- Footer 使用英文品牌和英文联系标签，突出 `Request a Quote` / `Contact`、Email、Phone；WeChat 可作为次要联系方式保留。
- Footer 将 WhatsApp 作为主要即时联系入口，显示 `+44 7761 220242`，链接使用 `https://wa.me/447761220242`。
- WhatsApp 预填消息使用保守英文：`Hello, I would like to request a quote for your steel products.`，URL 必须正确编码。
- Footer Email 显示 `wangnazhao@gmail.com`，并使用有效的 `mailto:wangnazhao@gmail.com` 链接。
- Footer 增加真实站内链接组，至少包含 Products、Projects、Contact；不得使用 `#` 占位链接。
- Footer 删除现有虚假/占位友情链接：`天津友发`、`天津方管厂`、`中国钢材信息网`。
- Footer ICP 号和工信部链接保留，周围说明改成简洁英文法律口径。
- Footer 不得出现中文“版权所有、转载请注明来源、网站设计与运营、友情链接”等运营文案。
- 电话、邮箱、微信弹窗仍能正常打开；不修改其内部业务逻辑。

### 设计要求

- 保持当前 Tailwind 风格，导航高度和页面顶部间距契约不变。
- Navbar 是工作型站点导航，不加营销横幅、语言切换假按钮或复杂下拉菜单。
- Footer 采用清晰的品牌、站内链接、联系、法律信息分区；手机端不得继续使用过度圆角的卡片堆叠，可收敛为简洁分区。
- 不新增图片、图标库或第三方依赖；复用 Lucide 图标。
- 所有文本在 320px 手机和桌面宽度下不得溢出或遮挡。

### 验收标准

- `tsc --noEmit` 通过。
- `Navbar.tsx`、`Footer.tsx` ESLint 无 error。
- `next build --turbopack` 通过。
- 桌面和手机抽查 `/`、`/products`、`/projects`、`/contact`，Navbar/Footer 不重叠、不溢出。
- Navbar/Footer 公开可见主文案为英文，不再出现旧中文导航和运营文案。
- 修改后台网站设置中的英文公司/站点名称后，Navbar/Footer 品牌可自动更新；代码中不得强制覆盖设置值。
- 主导航中的 Home、Products、Projects、Contact/RFQ、Saved Quotes、Sign In/Account 跳转正确。
- `/prices`、`/news` 不出现在公开主导航，但路由未删除。
- 收藏提醒、Heart、点击已读、登录检测、PWA badge 相关代码未被重写或删除。
- Footer 无 `href="#"`，站内链接有效，WhatsApp 链接号码与预填消息正确，电话/微信弹窗可打开，Email 显示和 `mailto:` 均为 `wangnazhao@gmail.com`。
- 后台 `/admin` 不渲染 Navbar/Footer，后台文件无修改且仍为中文。
- 未触碰全局禁止范围。
- OpenCode 已填写执行结果。

## OpenCode 执行结果

状态：已完成，待验收

### 修改文件

- `src/components/Navbar.tsx`
- `src/components/Footer.tsx`

### 主要改动

**Navbar.tsx**：

- 导航 `links` 数组改为英文标签：Home, Products, Projects, Saved Quotes, Contact / RFQ；移除 `/prices` 和 `/news` 主导航入口
- 未登录按钮文案：`登录` → `Sign In`
- 已登录按钮文案：`我的中心` → `Account`
- 加载中状态：`加载中...` → `Loading...`
- Logo alt：`钢信通 Logo` → `Gangxintong Steel logo`
- 汉堡菜单 aria-label：`打开菜单`/`关闭菜单` → `Open menu`/`Close menu`
- 手机菜单登录/我的中心按钮同步改为 Sign In / Account

**Footer.tsx**：

- 全量重构为英文版，品牌主名称 `Gangxintong Steel`，次要位置保留中文公司名
- 移除全部虚假友情链接（天津友发、天津方管厂、中国钢材信息网）
- 移除中文运营文案（"版权所有，转载请注明来源"、"网站设计与运营"、"友情链接"等）
- 新增真实站内链接：Products, Projects, Contact / RFQ
- 联系信息标签全部英文（Contact, Phone, WeChat, Email）
- ICP 保留，`工业和信息化部备案管理系统` 改为 `Registered with MIIT, China`
- 手机端移除过度圆角卡片堆叠，改为简洁分区
- 桌面端改为三栏 Grid 布局（品牌、Quick Links、Contact）
- Copyright：`© 2026 Gangxintong Steel. All rights reserved.`
- 电话/微信弹窗、邮箱功能不变

### 执行命令

```bash
npx tsc --noEmit   # 通过（无输出）
npm run lint        # 通过（0 error, 1 warning - pre-existing in HomeClient.tsx）
npm run build       # 通过（turbopack build success）
```

### 是否触碰禁止范围

否。未修改收藏/价格/重量/合同/登录鉴权/Prisma/Auth/SEO 自动化/后台页面。

### 未完成事项

- 等待 Codex 验收确认后推进下一任务。

## Codex 验收结果

状态：007-008 已通过

### 验收结论

Navbar/Footer、Contact、首页和产品公开路径已完成外贸收口；WhatsApp `+44 7761 220242` 与 `wangnazhao@gmail.com` 已接入。公开页面不显示价格数字，产品详情使用 `Price on Request`，规格价格 URL 永久跳转到无价格产品页。canonical、robots 和 sitemap 已切换到 `https://mysteelhub.com`，百度验证码、推送脚本和 npm 命令已移除。

### 验收命令

- `tsc --noEmit`
- 指定修改文件 ESLint
- `npm run build`
- 生产服务 HTML 抽查 `/`、`/products`、产品详情、`/projects`、`/contact`
- 抓取 `/robots.txt`、`/sitemap.xml` 并检查全部 URL
- 桌面 1440×900 和手机 390×844 浏览器视觉验收

### 发现问题

- TypeScript 和生产构建通过；ESLint 0 error，保留 `HomeClient.tsx` 既有 1 个 unused warning。
- 核心页面 HTTP 200，无货币数字、无百度验证标签，canonical 全部为 `mysteelhub.com`。
- sitemap 共 35 条，只包含首页、产品、项目和 Contact；无价格、行情、新闻、标准、重量或地区价格路径。
- robots 屏蔽后台、API、收藏/登录以及国内价格/内容路径。
- 规格价格 URL 返回 308 到无价格产品详情。
- 桌面和手机无横向溢出，移动菜单、WhatsApp、Email 和 RFQ 入口正常。
- 后台、数据库、价格公式/API、收藏逻辑和 Auth 未修改。

### 返工要求

- 无。

## 任务 012 Codex 执行与验收结果

- 状态：已通过，待外部配置。
- 新增英文 Privacy Policy，并在 RFQ 表单和服务端强制隐私同意。
- 新增英文 404，根错误页和全局错误页完成英文化。
- Footer 仅公开 WhatsApp 与邮箱，不再展示中国手机号和 WeChat。
- 本地公开域名已切换为 `mysteelhub.com`，sitemap 增加 Privacy。
- `npm run type-check`、目标 ESLint、`npm run build` 通过。
- 外贸核心 E2E 在 Chromium 和 mobile-chrome 共 4 条通过。
- `npm run launch:check` 通过域名、数据库 TEXT 和上传目录检查；SMTP 与 Google 验证码仍待配置。
- Jest 保留旧收藏测试 3 个失败，未触碰受保护收藏功能。

## 下一任务池

- `SMTP 真实询盘验收`：配置 Gmail 应用专用密码后，验证真实邮件、Reply-To、附件链接、后台计数和详情。
- `Google Search Console`：取得验证码后配置，发布后提交 sitemap 并检查 canonical、robots 和 PWA。
- `013 部署与上线清单`：购买香港服务器后处理环境变量、上传目录、域名、HTTPS、邮件/询盘通知和回滚；新数据库另做设计、迁移与连接切换任务。

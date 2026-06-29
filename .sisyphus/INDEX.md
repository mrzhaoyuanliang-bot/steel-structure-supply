# 开发文档总索引

- 最后更新：2026-06-28
- 默认读取顺序：`AGENTS.md` -> `INDEX.md` -> 当前功能文档
- 原则：只在需要时打开单个 `plans/*.md`；研究文档和排障 notes 默认不读

## 当前进行中

| 功能                                   | 文件                                                        | 状态                               | 下一步                                                                                                          |
| -------------------------------------- | ----------------------------------------------------------- | ---------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| MySQL 连接池失序告警恢复               | `plans/mysql-packet-warning-recovery.md`                    | 已完成                             | 重启 dev server 后刷新首页，确认 console 不再出现 `got packets out of order`                                    |
| 基础价格类软下架                       | `plans/base-price-publish-toggle.md`                        | 代码完成，待重启/验收              | 重启服务后手工编辑/下架带钢或镀锌卷，抽查保存提示、前台隐藏与后台重上架                                        |
| 重量计算统一统计工具                   | `plans/weight-unified-stat-tool.md`                         | 代码完成，待手工验收               | 抽查型钢品种下拉、统计列表在重量列表上方；分别加入带钢、管类、型钢统计，确认汇总重量正确                        |
| 型钢查表重量换算                       | `plans/section-weight-calculator.md`                        | 已完成                             | 执行更新后的型钢重量种子 SQL 后，抽查角钢/槽钢/工字钢/H 型钢下拉、扁钢/圆钢默认 6 米支重和支吨互算              |
| DQZ 矩阵列表厂家标识                   | `plans/dqz-matrix-list-factory-label.md`                    | 已完成                             | 手工打开管类/型钢矩阵页，确认 DQZ 草稿显示“厂家：宝升/宝生”等厂家名                                             |
| 发货司机信息自动带出                   | `plans/delivery-driver-profile-autofill.md`                 | 已完成                             | 手工验证创建页和编辑页车号/姓名/电话互相带出                                                                    |
| 价格采集、合同账单与重量显示修复       | `plans/price-contract-billing-weight-fixes.md`              | 已完成                             | 手工复核 DQZ 草稿列表、供应商账单、合同签订日期和重量页换算显示                                                 |
| 供应商收票显示与进货单手机编辑修复     | `plans/supplier-invoice-and-mobile-purchase-edit-fix.md`    | 已完成                             | 发布后手工复核收票保存后记录立即显示，并在手机端修改进货单规格保存                                              |
| 经营管理系统接入与合同链迁出           | `plans/management-system-integration.md`                    | 灰度切换工具完成，待选择测试账号   | 指定测试账号后执行冻结、迁移、命令和回退验收                                                                    |
| 重量页数量与吨数联动换算               | `plans/weight-quantity-tonnage-conversion.md`               | 已完成                             | 发布前用手机端宽度抽查输入框布局和数字键盘体验                                                                  |
| 手机端明细卡片样式统一                 | `plans/mobile-price-detail-card-style-align.md`             | 已完成                             | 后续新增手机端价格表或优化合同链其他节点时，按该文件“新版标准样式定义”执行                                      |
| 后台账单财务逻辑优化                   | `plans/admin-billing-finance-logic-optimization.md`         | 已完成                             | 手工打开客户账单、供应商账单、已付清应付款详情和已付清进货单详情页复核显示                                      |
| 后台交易看板收款状态优化               | `plans/admin-pipeline-payment-status-optimization.md`       | 已完成                             | 业务确认 `PENDING_CONFIRMATION` 结算单是否计入后台应收汇总                                                      |
| 登录系统安全与状态统一                 | `plans/auth-login-security-hardening.md`                    | 已完成                             | 手工验证前台登录后首页快照不含税价、后台导入源配置和无效 cookie 拒绝                                            |
| 收藏列表加载性能优化                   | `plans/favorites-list-load-performance.md`                  | 已完成                             | 使用已登录账号打开 `/favorites`，在 Network 中确认首屏不再出现 `/api/public/quotes`                             |
| 首页打开速度优化                       | `plans/home-load-performance.md`                            | 已完成                             | 发布前用真机复核首页默认 hero 视觉和透明 Logo；后续可单独评估全站重复请求收敛                                   |
| 后台网站设置可靠性与体验优化           | `plans/admin-settings-p1-reliability.md`                    | 四块并排布局完成，待确认           | 手工确认四块 `2 x 2` 布局、字段 label、桌面端和手机端设置页填写体验                                             |
| 我的中心 UI 优化                       | `plans/me-center-ui-polish.md`                              | 已完成                             | 使用登录态浏览器手工打开 `/me`，复核桌面端和手机端视觉                                                          |
| 首页 Banner UI 优化                    | `plans/home-banner-ui-polish.md`                            | 已完成                             | 发布前可再手工打开首页，确认桌面端首屏和手机端首屏视觉稳定                                                      |
| 收藏页未登录引导 UI 优化               | `plans/favorites-login-gate-ui-polish.md`                   | 已完成                             | 发布前可再手工打开 `/favorites` 未登录态抽查一次                                                                |
| 收藏未登录页手机端标题换行修复         | `plans/favorites-login-gate-mobile-title-wrap.md`           | 已完成                             | 手机端打开 `/favorites` 未登录态，确认标题两行展示正常                                                          |
| 联系页 UI 转化优化                     | `plans/contact-page-ui-polish.md`                           | 已完成                             | 手工打开 `/contact`，用窄屏手机宽度确认公司名保持单行，并点击“扫码加微信”确认二维码弹窗显示                     |
| 产品中心首屏入口优化                   | `plans/products-center-ui-entry-polish.md`                  | 已完成                             | 可单独检查产品图加载失败的资源地址，确认是图片缺失、路径错误还是本地环境资源未同步                              |
| 价格查询页查价效率优化                 | `plans/price-query-ui-density-polish.md`                    | 已完成                             | 手工打开 `/prices`，检查桌面端收起/展开、首屏行数和表头显示                                                     |
| 后台仪表盘爬虫过滤                     | `plans/dashboard-bot-filter.md`                             | 已完成                             | 发布后观察仪表盘 PV/UV 是否回落到合理区间                                                                       |
| 厂家明细价目表审核                     | `plans/detail-price-import-review.md`                       | 已完成                             | 手工上传基础价/管类/型钢 Excel，确认分组列表、审核加载、保存入库流程                                            |
| 首页新闻与关于区风格统一               | `plans/home-news-about-style-align.md`                      | 已完成                             | 首页主要内容区风格已基本统一；后续可单独评估手机端全局悬浮按钮遮挡问题                                          |
| 首页项目区风格统一                     | `plans/home-project-section-style-align.md`                 | 已完成                             | 如继续统一首页下方风格，下一步处理新闻区和关于我们                                                              |
| 首页行情快照风格统一                   | `plans/home-market-snapshot-style-align.md`                 | 已完成                             | 如继续统一首页下方风格，下一步处理 `热门项目 · 加工与定制` 区域                                                 |
| 首页第二屏采购路径简化                 | `plans/home-second-screen-simplify.md`                      | 已完成                             | 继续观察下方行情区、项目区与新版第二屏的风格衔接；如不统一，下一步单独优化                                      |
| 后台数据仪表盘口径统一                 | `plans/admin-dashboard-metrics-logic-align.md`              | 已完成                             | 发布或本地启动后，手工打开 `/admin/dashboard` 核对数值和文案                                                    |
| 后台账单发票保存修复                   | `plans/admin-billing-invoice-save-fix.md`                   | 已完成                             | 手工在客户账单、供应商账单各修改/删除一条测试发票，确认汇总刷新                                                 |
| 首页业务星链                           | `plans/home-business-graph.md`                              | 已完成                             | 本地服务启动后复核首屏右侧数据舱效果，并发布前真机复核第二屏星链与下排展示                                      |
| 站点 Logo 更新                         | `plans/site-logo-refresh.md`                                | 已完成                             | 发布后在桌面端、移动端和已安装 PWA 上确认图标缓存已刷新                                                         |
| AI Context 更新节流                    | `plans/ai-context-update-throttle.md`                       | 已完成                             | 发布后手机端确认 Console 不再持续刷 `AI Context Updated`                                                        |
| SEO 索引质量收口                       | `plans/seo-index-quality-tightening.md`                     | 已完成                             | 发布后重新提交 sitemap，并观察 GSC 索引量与曝光变化                                                             |
| 首页有价产品标签性能优化               | `plans/home-priced-product-tags-performance.md`             | 已完成                             | 发布后用浏览器 Network 再抽查首页首屏和有价产品标签接口耗时                                                     |
| 产品中心数据加载性能优化               | `plans/product-center-data-loading-performance.md`          | 已完成                             | 发布后用浏览器 Network 抽查 `/products` 首屏响应时间                                                            |
| 钢材智能查询页性能优化                 | `plans/price-query-page-performance.md`                     | 查询入口收口完成，待 DDL/同步/验收 | 执行 `product_price_flat` 补列 SQL 后生成 Prisma Client，同步历史扁平表，并抽查 `/prices`、详情页和智能查价接口 |
| 后台产品管理页修复                     | `plans/admin-products-management-fixes.md`                  | 已完成，待线上手工验收             | 线上手工打开 `/admin/products`，抽查编辑保存、矩阵入口和移动端统计入口                                          |
| 后台产品管理页 UI 优化                 | `plans/admin-products-management-ui-polish.md`              | 已定稿，待手工业务验收             | 手工打开 `/admin/products`，抽查规格简易/专业切换、主图移除保存、筛选换行和更多菜单不裁切                       |
| 后台产品列表管类矩阵入口修复           | `plans/admin-products-pipe-matrix-entry-fix.md`             | 已完成                             | 手工打开 `/admin/products`，点击方管/镀锌方矩管“矩阵”，确认进入价格快照透视页                                   |
| 地区品类 SEO 承接页                    | `plans/local-product-category-seo-pages.md`                 | 已完成                             | 发布后重提 sitemap，并抽查地区词、厂家词、规格词展现                                                            |
| SEO 内链增强                           | `plans/seo-internal-link-enhancement.md`                    | 已完成                             | 发布后抽查规格页、地区页、价格查询页内链点击                                                                    |
| SEO 后续计划清单                       | `plans/seo-roadmap.md`                                      | 已建立                             | 下周观察抓取和展现词；下个月规划厂家/来源页和价格表聚合页                                                       |
| 产品详情管型钢涨跌箭头修复             | `plans/product-detail-structured-market-delta.md`           | 已完成                             | 发布后抽查管类、型钢类详情页；有涨跌差值的价格卡片应显示箭头                                                    |
| 产品详情主图微闪优化                   | `plans/product-detail-main-image-flash-fix.md`              | 已完成                             | 手工打开 `/products` 进入详情页，确认主图不再微闪；切换缩略图确认图片正常                                       |
| 首页收藏品种按有价产品展示             | `plans/home-favorite-product-priced-list.md`                | 已完成                             | 发布后打开首页，确认“① 收藏品种”包含有价型钢类产品                                                              |
| iOS 产品中心手势返回闪烁修复           | `plans/ios-product-center-swipe-back-flash-fix.md`          | 已完成                             | 发布后用 iPhone Safari/PWA 从详情页右滑返回产品中心，确认列表不再闪一下                                         |
| iOS 左右滑动切页闪烁修复               | `plans/ios-swipe-page-flash-fix.md`                         | 已暂停                             | 已恢复手机端原导航交互；如继续处理需另起不影响导航的方案                                                        |
| 前台页面切换白屏闪烁修复               | `plans/site-navigation-white-flash-fix.md`                  | 已完成                             | 发布后抽查桌面导航和手机端左右滑动切页体验                                                                      |
| 已删除产品旧链接 301                   | `plans/deleted-product-legacy-301.md`                       | 已完成                             | 发布或重启 Next 服务后，抽查热轧带钢 196\*2.5 旧链接是否永久跳转                                                |
| 合同详情明细表对齐进货明细样式         | `plans/contract-detail-item-table-purchase-style.md`        | 已完成                             | 手机端复核合同详情商品明细卡片和汇总区域                                                                        |
| 结算单详情平面卡片样式收敛             | `plans/settlement-order-detail-flat-card-style.md`          | 已完成                             | 手机端复核结算单详情整页卡片、明细表和摘要区层级是否一致                                                        |
| 结算链路收款节点状态修复               | `plans/settlement-flow-payment-node-state-fix.md`           | 已完成                             | 手工复核结算单详情页：未收款时收款节点不显示已完成                                                              |
| 装车单详情平面卡片样式收敛             | `plans/loading-order-detail-flat-card-style.md`             | 已完成                             | 手机端复核装车单详情整页卡片与表格区域层级是否一致                                                              |
| 留货单详情平面卡片样式收敛             | `plans/hold-order-detail-flat-card-style.md`                | 已完成                             | 手机端复核留货单详情主信息卡片是否与合同详情页层级一致                                                          |
| 合同详情平面卡片样式收敛               | `plans/contract-detail-flat-card-style.md`                  | 已完成                             | 手机端复核合同正文和合同完结卡片的视觉一致性                                                                    |
| 装车列表手机端头部 UI 优化             | `plans/loading-orders-list-header-ui.md`                    | 已完成                             | 手机端复核装车列表头部标题、说明和返回按钮视觉层级                                                              |
| 合同列表手机端固定操作栏               | `plans/contracts-list-mobile-fixed-actions.md`              | 已完成                             | 手机端空合同列表确认底部删除按钮显示“删除”且为禁用态                                                            |
| 产品规格 SEO 承接页                    | `plans/product-spec-seo-pages.md`                           | 已完成                             | 发布后重提 sitemap，并抽查 3-5 个规格页的百度收录与标题展示                                                     |
| 产品中心产品族 SEO 改造                | `plans/product-center-family-seo.md`                        | 已完成                             | 手工复核产品中心卡片展示，再单独规划规格 SEO 承接页                                                             |
| SEO 运行时元信息源                     | `plans/seo-runtime-meta-source.md`                          | 已完成                             | 发布后确认生产机 `public/logs` 持久化，并手动触发一次 SEO 更新                                                  |
| 收藏页手机端底部操作栏                 | `plans/favorites-mobile-action-bar.md`                      | 已完成                             | 手工打开手机端收藏页，确认底部栏不遮挡最后一条收藏卡片                                                          |
| PWA 收藏价格红点提醒                   | `plans/pwa-favorite-price-badge.md`                         | 已完成                             | 发布后在已安装 PWA 上验证收藏价格更新红点出现，进入收藏页后清除                                                 |
| 每日价格表新闻                         | `plans/daily-price-report-news.md`                          | 已完成                             | 观察 PM2 09:15 生成与 09:35 百度推送日志，确认无价格更新时不生成新日报                                          |
| SEO 技术基础收口                       | `plans/seo-technical-foundation.md`                         | 已完成                             | 发布后重提 sitemap，并确认生产百度推送日志与 state 文件持久化                                                   |
| 采购链付款流程链路检查                 | `plans/purchase-chain-payment-flow-check.md`                | 已完成                             | 手工打开付款单详情页，确认流程链路不再提示“链路参数无效”                                                        |
| 首页性能与行情 UI 优化                 | `plans/home-performance-and-market-ui.md`                   | 已完成                             | 手工复核首页行情判断卡片，确认最近有效快照完整展示                                                              |
| 首页行情数据与 UI 状态优化             | `plans/home-ui-data-optimization.md`                        | 已完成                             | 手工复核首页排版；生产环境发布后确认 Logo 404 消失                                                              |
| 结算单明细样式与确认后收款入口         | `plans/settlement-detail-style-and-payment-entry.md`        | 已完成                             | 手工验证结算确认后收款节点点亮，以及结算明细表桌面端列宽与输入体验                                              |
| 进货确认后点亮应付货款并对齐应付明细表 | `plans/purchase-confirm-payable-and-detail-align.md`        | 已完成                             | 手工验证进货单确认后采购链点亮与应付页明细列口径                                                                |
| 进货单来源数量改为留货映射             | `plans/purchase-order-source-quantity-from-hold-mapping.md` | 已完成                             | 手工验证带钢/方矩管场景，确认来源数量与合同下一步悬浮窗一致                                                     |
| 装车转进货详情读取修复                 | `plans/loading-to-purchase-detail-fetch-fix.md`             | 已完成                             | 手工从装车单再次生成进货单，确认详情页不再报“未找到进货单”                                                      |
| 进货单详情页 UI 重设计                 | `plans/purchase-order-detail-ui-redesign.md`                | 已完成                             | 手工验证桌面端操作区无重复，手机端查看态/编辑态按钮切换及草稿删除入口正常                                       |
| 装车单计划装车数量 / 过磅重量重构      | `plans/loading-order-planned-vs-weighed-refactor.md`        | 待开始                             | 明确字段与页面映射表，再按“详情页/编辑页 -> PDF -> 复制文案”顺序改造                                            |
| 发货单创建页 UI 与收货映射修复         | `plans/delivery-order-create-ui-and-consignee-mapping.md`   | 已完成                             | 手工验证合同直发/装车转发货两条入口，确认创建页映射与 PDF 保持分离                                              |
| 发货单复制文案重量重复修复             | `plans/delivery-order-copy-text-weight-dup-fix.md`          | 已完成                             | 手工验证重量型明细复制文本，确认只保留一份重量描述                                                              |
| 发货单编辑区 UI 收敛                   | `plans/delivery-order-editor-ui-polish.md`                  | 已完成                             | 手工打开发货单详情页，确认默认查看态简洁，点击“编辑信息”可展开并保存                                            |
| 装车单编辑区 UI 收敛                   | `plans/loading-order-editor-ui-polish.md`                   | 已完成                             | 手工验证桌面端与手机端装车单编辑页，确认输入保存与补差提示正常                                                  |
| 装车单复制文案实际重量对齐             | `plans/loading-order-copy-text-actual-weight-align.md`      | 已完成                             | 手工验证复制文案明细与总重量都按实际重量口径展示                                                                |
| 装车单复制文案按司机装货口径           | `plans/loading-order-copy-text-driver-instruction-align.md` | 已完成                             | 手工验证复制文案只显示装货数量，不带过磅重量                                                                    |
| 装车单 PDF 明细数量与重量口径调整      | `plans/loading-order-pdf-quantity-weight-label-align.md`    | 已完成                             | 手工重新导出装车单 PDF，确认明细表改为留货数量和过磅重量                                                        |
| 装车单编辑区件支列错位修复             | `plans/loading-order-editor-packcount-column-fix.md`        | 已完成                             | 手工验证吨/件/支三种装车场景，确认件支列只显示自动映射信息                                                      |
| 装车单手机端进货单入口                 | `plans/loading-order-mobile-purchase-action.md`             | 已完成                             | 手机端手工打开装车单详情，确认底部“进货单”可唤起选择弹窗                                                        |
| 留货单中间信息卡片表格化               | `plans/hold-order-related-cards-table-ui.md`                | 已完成                             | 手工验证列表区对齐、当前页高亮与跳转行为                                                                        |
| 合同页链路看板按当前账号隔离修复       | `plans/contracts-pipeline-viewer-scope-fix.md`              | 已完成                             | 手工验证切换账号后链路卡片与合同列表一致，节点可进入                                                            |
| 利润详情手机端费用保存按钮修复         | `plans/profit-mobile-fee-save-button-fix.md`                | 已完成                             | 手机端手工添加一笔利润费用，确认底部“保存费用”按钮可见且保存成功                                                |
| 采购付款单测试清理删除入口             | `plans/purchase-payment-record-delete-for-test-cleanup.md`  | 已完成                             | 删除测试付款单后，回到进货单改草稿并继续删除采购链路                                                            |
| 销售收款单测试清理删除入口             | `plans/sales-payment-record-delete-for-test-cleanup.md`     | 已完成                             | 删除测试收款单后，继续清理销售链结算单、发货单等上游单据                                                        |
| 库存脏数据清理指引                     | `plans/inventory-dirty-data-cleanup-guidance.md`            | 已完成                             | 手工打开库存详情，确认能看到关联装车单并按链路处理                                                              |
| 合同列表隐藏空未完成链路               | `plans/contracts-hide-empty-in-progress-flow.md`            | 已完成                             | 手工复核合同列表页无未完成合同时不显示链路区                                                                    |
| 合同链路逻辑优化                       | `plans/contract-pipeline-logic-optimization.md`             | 已完成                             | 手工打开含抹零/采购费用的合同详情，复核收款、付款和利润节点状态                                                 |
| 收藏精确到报价行                       | `plans/favorite-row-level-key.md`                           | 已完成                             | 手工打开价格详情页，分别收藏同规格不同仓库的多行，确认按钮状态和收藏页列表都按行区分                            |
| WT 规格解析口径统一                    | `plans/wt-spec-parsing-consistency.md`                      | 已完成                             | 手工验证智能查价和报价接口对 `1000*0.3`、`0.3*1000` 返回一致                                                    |
| 产品详情页规格解析收敛                 | `plans/product-detail-parser-convergence.md`                | 已完成                             | 手工打开详情页，抽查板卷、方矩管、圆管、C/Z 型钢、角钢/槽钢默认规格回填和规格列展示是否和查价接口一致           |
| 后台规格透视支持管类型钢快照           | `plans/admin-spec-preview-snapshot-mode.md`                 | 已完成                             | 手工打开 `/admin/spec-preview/[id]`，从下拉分别选择基础价、管类、型钢，确认展示模式和字段正确                   |
| 价格矩阵逻辑加固                       | `plans/price-matrix-logic-hardening.md`                     | 已完成                             | 手工复核管类空保存、坐标回显、支重矩阵未命中、型钢选项接口                                                      |
| 矩阵重量公式收口                       | `plans/matrix-weight-formula-convergence.md`                | 已完成                             | 手工抽查基础价矩阵生成，确认 `weight` 字段仍按原精度展示                                                        |
| 价格矩阵上下架                         | `plans/price-matrix-publish-toggle.md`                      | 已完成                             | 执行 DDL、生成 Prisma Client 后手工验证下架/上架链路                                                            |
| 后台矩阵列表加载性能优化               | `plans/admin-matrix-list-performance.md`                    | 已完成                             | 手工打开 `/admin/prices?tab=pipe` 和 `/admin/prices?tab=steel`，确认列表接口耗时下降                            |

## 已完成功能

| 功能                                 | 文件                                              | 日期       |
| ------------------------------------ | ------------------------------------------------- | ---------- |
| 经营系统主数据与身份配合             | `plans/management-master-data-support.md`         | 2026-06-21 |
| 业务时间固定上海时区                 | `plans/business-timezone-shanghai-fix.md`         | 2026-06-03 |
| 后台交易看板卡片压缩                 | `plans/admin-pipeline-card-compact-flow.md`       | 2026-04-30 |
| 后台交易看板合同查看路由             | `plans/admin-pipeline-admin-contract-routing.md`  | 2026-04-30 |
| 后台交易看板完整链路适配             | `plans/admin-pipeline-full-flow-fit.md`           | 2026-04-30 |
| 进货单详情手机端固定操作栏           | `plans/purchase-detail-mobile-fixed-actions.md`   | 2026-04-30 |
| 结算详情操作按钮收敛                 | `plans/settlement-detail-actions-ui-polish.md`    | 2026-04-29 |
| 合同手机端利润入口                   | `plans/contract-mobile-profit-entry.md`           | 2026-04-29 |
| 合同数量输入规则                     | `plans/contract-quantity-input-rules.md`          | 2026-04-17 |
| Admin 合同看板鉴权修复               | `plans/admin-contract-pipeline-auth-fix.md`       | 2026-04-18 |
| 严格单合同发货                       | `plans/strict-single-contract-delivery.md`        | 2026-04-18 |
| 合同重量单行展示                     | `plans/contract-weight-ui-single-line.md`         | 2026-04-18 |
| 合同留货自动入库                     | `plans/contract-hold-auto-inventory.md`           | 2026-04-18 |
| 装车单件支信息默认映射               | `plans/loading-order-packcount-defaults.md`       | 2026-04-19 |
| 结算单重量继承装车实际重量并允许修改 | `plans/settlement-weight-from-loading-actual.md`  | 2026-04-20 |
| 进货单合同列表联动                   | `plans/purchase-order-contract-list.md`           | 2026-04-19 |
| 进货单装车映射口径修复               | `plans/purchase-order-loading-mapping-fix.md`     | 2026-04-20 |
| 应付款列表与详情样式统一             | `plans/payable-list-and-ui-align.md`              | 2026-06-18 |
| 进货单付款入口与付款单页面统一       | `plans/purchase-payment-entry-ui-align.md`        | 2026-04-19 |
| 采购链应付汇总与付款状态             | `plans/pipeline-purchase-payment-status.md`       | 2026-04-20 |
| 采购链应收发票聚合口径               | `plans/pipeline-purchase-invoice-aggregate.md`    | 2026-04-20 |
| 付款节点付款单列表                   | `plans/purchase-payment-record-list.md`           | 2026-04-20 |
| 付款节点聚合列表入口                 | `plans/pipeline-purchase-payment-list-entry.md`   | 2026-04-20 |
| 销售链收款节点聚合列表入口           | `plans/pipeline-sales-payment-list-entry.md`      | 2026-04-20 |
| `.sisyphus` 一致性检查脚本           | `plans/sisyphus-index-consistency-check.md`       | 2026-04-20 |
| 合同 PDF 样式优化                    | `plans/contract-pdf-style-refresh.md`             | 2026-04-21 |
| 装车单 PDF 样式对齐                  | `plans/loading-order-pdf-style-align.md`          | 2026-04-21 |
| 收藏报价清单 PDF 样式对齐            | `plans/favorites-quote-pdf-style-align.md`        | 2026-04-21 |
| 合同链路手机端 UI 检查               | `plans/contract-mobile-ui-checklist.md`           | 2026-04-22 |
| 发货单抬头合同映射                   | `plans/delivery-order-header-contract-mapping.md` | 2026-04-22 |

## 研究与背景

| 类型     | 文件                                    | 说明                     |
| -------- | --------------------------------------- | ------------------------ |
| 业务背景 | `business-model.md`                     | 长期稳定背景，可按需读取 |
| 研究文档 | `plans/personal-jarvis-architecture.md` | 研究材料，默认续开发不读 |

## 模板

| 用途         | 文件                        |
| ------------ | --------------------------- |
| 功能摘要模板 | `templates/feature-plan.md` |
| 排障记录模板 | `templates/notes.md`        |

## 使用约定

- 新功能：直接基于 `templates/feature-plan.md` 创建 `plans/功能名.md`
- 开发中：只更新结论、涉及文件、下一步、风险
- 需要排障：另写 notes，避免把过程堆进功能摘要
- 功能完成：把文档压缩成最终结论，避免持续追加流水账

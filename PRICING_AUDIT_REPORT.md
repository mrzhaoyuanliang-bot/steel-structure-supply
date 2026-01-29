# 价格矩阵快照和审计逻辑检查报告

## 🚨 发现的关键问题

### 1. **快照库数据不一致问题**

#### 问题描述

- **snapshot-daily API** (第24-27行) 快照写入缺少来源字段
- **snapshot-manual API** (第90-93行) 快照写入包含完整来源字段
- **审计API** (第102-105行) 查询规则没有按厂家过滤

#### 具体问题

```sql
-- snapshot-daily 写入（缺少来源字段）
INSERT INTO market_base_price_snapshot (snapshotAt, productType, warehouseName, basePrice)
VALUES (?, ?, ?, ?)

-- snapshot-manual 写入（包含来源字段）
INSERT INTO market_base_price_snapshot (
  snapshotAt, productType, warehouseName, basePrice,
  sourceType, sourceKey, sourceName, includeTax, currency
) VALUES (...)
```

#### 影响

⚠️ **审计结果和实际计算不匹配**

- 审计时获取所有厂家的规则（没有过滤）
- 实际矩阵生成时只获取对应厂家的规则
- 导致审计价格可能使用其他厂家的规则

### 2. **数据表结构分析**

#### market_base_price_snapshot 表结构

```sql
CREATE TABLE market_base_price_snapshot (
  id INT AUTO_INCREMENT PRIMARY KEY,
  snapshotAt DATETIME NOT NULL,
  productType VARCHAR(255) NOT NULL,
  sourceType VARCHAR(50) DEFAULT NULL,  -- 重要：区分数据来源
  sourceKey VARCHAR(255) DEFAULT NULL,  -- 重要：来源标识
  sourceName VARCHAR(255) DEFAULT NULL,  -- 重要：来源名称
  warehouseName VARCHAR(255) NOT NULL,
  basePrice DECIMAL(10,2) NOT NULL,
  includeTax TINYINT(1) DEFAULT 1,
  currency VARCHAR(10) DEFAULT 'CNY',
  createdAt TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updatedAt TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_product_snapshot (productType, snapshotAt DESC),
  INDEX idx_source_type (sourceType),
  INDEX idx_created_at (createdAt DESC)
);
```

### 3. **审计计算逻辑正确性验证**

#### ✅ 正确的部分

1. **价格公式一致**：审计和生成矩阵使用相同的核心公式
2. **税率计算正确**：`includeTax` 字段处理正确
3. **钢铁取整规则**：所有模块都使用相同的取整逻辑
4. **规则应用逻辑**：`applyPriceRules` 函数调用一致

#### ❌ 有问题的部分

1. **规则过滤不一致**：
   - `spec-audit`: `where: { productType, isActive: true }`
   - `generate-matrix`: `where: { productType, isActive: true, ...sourceWhereForQuery(factoryName) }`

### 4. **根本原因分析**

#### 核心问题

**审计API没有按厂家过滤规则，导致：**

- 审计时应用了所有厂家的价格规则
- 实际矩阵生成时只应用对应厂家的规则
- 两边计算结果不一致

#### 影响范围

- **审计准确性**：审计价格可能偏高
- **数据可信度**：用户看到的价格和审计价格对不上
- **业务逻辑**：价格规则按厂家设计的初衷失效

### 5. **其他发现**

#### A. 快照时间戳处理

- `snapshot-daily`：使用本地时间构造 `dayStr`
- `snapshot-manual`：使用 `new Date()` 并转换为字符串
- **建议**：统一使用UTC时间戳

#### B. 重复快照风险

- `generate-matrix` 每次都会写入 `market_base_price_snapshot`
- 建议增加去重检查逻辑

### 6. **修复方案建议**

#### 🚨 立即修复（高优先级）

**1. 修复审计API规则过滤**

```typescript
// spec-audit/route.ts 第102-105行
const factoryName = normalizeSourceName((base as any).factory);
const rawRules: ProductPriceRuleRow[] = await prisma.productpricerule.findMany({
  where: {
    productType,
    isActive: true,
    ...sourceWhereForQuery(factoryName), // 🔑 添加这行
  },
  orderBy: [{ ruleType: "asc" }, { condition: "asc" }],
});
```

**2. 修复快照库缺失字段**

```typescript
// snapshot-daily/route.ts 第24-27行
await prisma.$executeRaw`
  INSERT INTO market_base_price_snapshot (
    snapshotAt, productType, warehouseName, basePrice,
    sourceType, sourceKey, sourceName, includeTax, currency  // 🔑 添加这些字段
  ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
`;
```

#### 📋 后续优化（中优先级）

**3. 统一时间戳处理**

- 所有快照API统一使用 `new Date().toISOString()`
- 在展示层进行时区转换

**4. 快照去重机制**

- 在写入前检查是否已存在相同条件快照
- 基于时间窗口（如5分钟内）避免重复

### 7. **验证检查**

#### 数据一致性验证SQL

```sql
-- 检查快照缺失来源字段的记录
SELECT COUNT(*)
FROM market_base_price_snapshot
WHERE sourceType IS NULL OR sourceKey IS NULL;

-- 检查同一产品不同厂家的价格差异
SELECT
  productType,
  sourceName,
  AVG(basePrice) as avgPrice,
  MAX(basePrice) as maxPrice,
  MIN(basePrice) as minPrice,
  COUNT(*) as count
FROM market_base_price_snapshot
WHERE snapshotAt >= DATE_SUB(NOW(), INTERVAL 7 DAY)
GROUP BY productType, sourceName
HAVING count > 1;
```

## 🎯 修复优先级

1. **P0 - 立即修复**：审计API规则过滤
2. **P0 - 立即修复**：快照库缺失字段
3. **P1 - 近期优化**：时间戳统一
4. **P1 - 近期优化**：快照去重机制

## 📊 影响评估

- **当前影响**：审计价格不准确，用户看到的价格和审计报告不一致
- **业务风险**：价格规则按厂家设计的核心功能失效
- **数据可信度**：价格数据存在逻辑不一致

**建议立即修复P0级别问题以确保系统价格计算的准确性。**

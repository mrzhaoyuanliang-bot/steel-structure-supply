// 数据库查询优化工具
import { prisma } from "@/lib/prisma";

/**
 * 查询优化配置
 */
export interface QueryOptimizationConfig {
  maxBatchSize?: number;
  enableCache?: boolean;
  cacheTimeout?: number;
}

/**
 * 批量查询工具
 */
export class BatchQueryOptimizer {
  private static readonly DEFAULT_BATCH_SIZE = 50;
  private static readonly DEFAULT_CACHE_TIMEOUT = 5 * 60 * 1000; // 5分钟

  private queryCache = new Map<string, { data: unknown; timestamp: number }>();

  /**
   * 批量获取用户收藏，优化N+1问题
   */
  async getFavoritesWithDetails(userId: string, config?: QueryOptimizationConfig) {
    const batchSize = config?.maxBatchSize || BatchQueryOptimizer.DEFAULT_BATCH_SIZE;

    // 1. 一次性获取所有收藏和相关产品信息
    const favorites = await prisma.favorite.findMany({
      where: { userId },
      orderBy: { createdAt: "desc" },
      include: {
        product: {
          select: {
            id: true,
            name: true,
            slug: true,
            productType: true,
            category: true,
            main_image: true,
          },
        },
      },
      take: batchSize * 2, // 限制数量，避免性能问题
    });

    // 2. 批量获取所有相关的快照数据
    const keys = favorites.map((f) => String(f.key || "").trim()).filter(Boolean);

    if (keys.length === 0) {
      return [];
    }

    // 3. 使用优化的快照查询
    const snapshotMap = await this.batchGetSnapshots(keys, config);

    // 4. 组合数据
    return favorites.map((favorite) => {
      const key = String(favorite.key || "").trim();
      const snapshot = snapshotMap.get(key);

      return {
        id: favorite.id,
        userId: favorite.userId,
        key: favorite.key,
        product: favorite.product,
        snapshot: snapshot || null,
        createdAt: favorite.createdAt,
      };
    });
  }

  /**
   * 批量获取快照数据，避免N+1查询
   */
  private async batchGetSnapshots(keys: string[], config?: QueryOptimizationConfig) {
    const cacheKey = `snapshots:${keys.join(",")}`;
    const cached = this.getCachedData(cacheKey, config?.cacheTimeout);

    if (cached) {
      return new Map(Object.entries(cached));
    }

    try {
      // 并行查询不同类型的快照表
      const [baseSnapshots, pipeSnapshots, steelSnapshots] = await Promise.all([
        this.getBaseSnapshots(keys),
        this.getPipeSnapshots(keys),
        this.getSteelSnapshots(keys),
      ] as const);

      const snapshotMap = new Map();

      // 合并所有快照数据
      (baseSnapshots as unknown[])
        .concat(pipeSnapshots as unknown[], steelSnapshots as unknown[])
        .forEach((snapshot) => {
          const record =
            snapshot && typeof snapshot === "object"
              ? (snapshot as Record<string, unknown>)
              : null;
          if (record?.key) {
            snapshotMap.set(record.key, snapshot);
          }
        });

      // 缓存结果
      this.setCachedData(cacheKey, Object.fromEntries(snapshotMap));

      return snapshotMap;
    } catch (error) {
      console.error("批量获取快照失败:", error);
      return new Map();
    }
  }

  /**
   * 获取基础产品快照
   */
  private async getBaseSnapshots(keys: string[]) {
    return await prisma.$queryRaw`
      SELECT 
        id,
        productType,
        spec,
        thickness,
        material,
        costTaxIncluded,
        costNet,
        basePrice,
        snapshotAt
      FROM spec_index 
      WHERE key IN ${keys}
        AND productType LIKE 'strip_%'
      LIMIT 100
    `;
  }

  /**
   * 获取管材快照
   */
  private async getPipeSnapshots(keys: string[]) {
    return await prisma.$queryRaw`
      SELECT 
        id,
        productType,
        spec,
        thickness,
        material,
        costTaxIncluded,
        costNet,
        basePrice,
        snapshotAt
      FROM spec_index 
      WHERE key IN ${keys}
        AND (productType LIKE '%pipe%' OR productType LIKE '%tube%')
      LIMIT 100
    `;
  }

  /**
   * 获取型钢快照
   */
  private async getSteelSnapshots(keys: string[]) {
    return await prisma.$queryRaw`
      SELECT 
        id,
        productType,
        spec,
        thickness,
        material,
        costTaxIncluded,
        costNet,
        basePrice,
        snapshotAt
      FROM spec_index 
      WHERE key IN ${keys}
        AND (productType LIKE '%steel%' OR productType LIKE '%c_%' OR productType LIKE '%z_%')
      LIMIT 100
    `;
  }

  /**
   * 优化的产品查询，避免N+1问题
   */
  async getProductsOptimized(params: {
    page: number;
    pageSize: number;
    query?: string;
    productType?: string;
  }) {
    const { page, pageSize, query, productType } = params;
    const skip = (page - 1) * pageSize;
    const take = Math.min(pageSize, 100);

    // 构建查询条件
    const whereConditions = [];

    if (query) {
      whereConditions.push(`
        (name ILIKE ${"%" + query + "%"} OR 
         spec ILIKE ${"%" + query + "%"} OR 
         category ILIKE ${"%" + query + "%"})
      `);
    }

    if (productType) {
      whereConditions.push(`productType = ${productType}`);
    }

    const whereClause = whereConditions.length > 0 ? "WHERE " + whereConditions.join(" AND ") : "";

    // 使用原生SQL优化查询，一次性获取所有需要的数据
    const products = await prisma.$queryRaw`
      SELECT 
        p.id,
        p.slug,
        p.name,
        p.category,
        p.productType,
        p.spec,
        p.price,
        p.price_no_tax,
        p.unit,
        p.main_image,
        p.standard_code as "standardCode",
        p.created_at as "createdAt",
        p.updated_at as "updatedAt",
        s.code as "standardCode",
        s.slug as "standardSlug",
        s.title as "standardTitle"
      FROM products p
      LEFT JOIN standards s ON p.standard_code = s.code
      ${whereClause}
      ORDER BY p.updated_at DESC
      LIMIT ${take}
      OFFSET ${skip}
    `;

    // 获取总数（优化：使用缓存）
    const cacheKey = `products_count:${JSON.stringify({ query, productType })}`;
    const cachedCount = this.getCachedData(cacheKey);

    let total;
    if (cachedCount !== undefined) {
      total = cachedCount;
    } else {
      const countResult = await prisma.$queryRaw<Array<{ total: number }>>`
        SELECT COUNT(*) as total
        FROM products p
        ${whereClause}
      `;
      total = Number(countResult[0]?.total || 0);
      this.setCachedData(cacheKey, total); // 缓存1分钟
    }

    return {
      products,
      total,
      page,
      pageSize,
      totalPages: Math.ceil(total / pageSize),
    };
  }

  /**
   * 获取缓存数据
   */
  private getCachedData(key: string, timeout?: number): unknown {
    if (!this.queryCache.has(key)) return null;

    const cached = this.queryCache.get(key)!;
    const now = Date.now();
    const cacheTimeout = timeout || BatchQueryOptimizer.DEFAULT_CACHE_TIMEOUT;

    if (now - cached.timestamp > cacheTimeout) {
      this.queryCache.delete(key);
      return null;
    }

    return cached.data;
  }

  /**
   * 设置缓存数据
   */
  private setCachedData(key: string, data: unknown) {
    this.queryCache.set(key, {
      data,
      timestamp: Date.now(),
    });

    // 定期清理过期缓存
    if (this.queryCache.size > 100) {
      this.cleanupCache();
    }
  }

  /**
   * 清理过期缓存
   */
  private cleanupCache() {
    const now = Date.now();
    const timeout = BatchQueryOptimizer.DEFAULT_CACHE_TIMEOUT;

    for (const [key, cached] of this.queryCache.entries()) {
      if (now - cached.timestamp > timeout) {
        this.queryCache.delete(key);
      }
    }
  }

  /**
   * 获取查询性能统计
   */
  getQueryStats() {
    return {
      cacheSize: this.queryCache.size,
      memoryUsage: process.memoryUsage(),
      cacheHitRate: 0, // TODO: 实现缓存命中率统计
    };
  }
}

/**
 * 数据库索引优化建议
 */
export const DATABASE_INDEXES = [
  // 收藏表索引
  "CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_favorite_userId_createdAt ON favorites (userId, createdAt DESC)",
  "CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_favorite_key ON favorites (key)",

  // 规格索引表索引
  "CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_spec_index_key ON spec_index (key)",
  "CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_spec_index_productType ON spec_index (productType)",
  "CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_spec_index_composite ON spec_index (productType, key)",

  // 产品表索引
  "CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_products_updated_at ON products (updated_at DESC)",
  "CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_products_product_type ON products (productType)",
  "CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_products_search ON products USING gin(to_tsvector('simple', name || ' ' || spec || ' ' || category))",

  // 价格规则表索引
  "CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_price_rules_composite ON productpricerule (productType, sourceName, isActive)",
  "CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_price_rules_product_type ON productpricerule (productType)",

  // 基础价格表索引
  "CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_base_prices_composite ON productbaseprice (productType, factory, updatedAt DESC)",
  "CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_base_prices_product_type ON productbaseprice (productType)",
];

/**
 * 应用数据库索引优化
 */
export async function applyDatabaseIndexes() {
  try {
    for (const indexSql of DATABASE_INDEXES) {
      await prisma.$executeRaw`${indexSql}`;
      console.log("索引创建成功:", indexSql);
    }
  } catch (error) {
    console.error("创建索引失败:", error);
  }
}

/**
 * 查询性能监控
 */
export class QueryPerformanceMonitor {
  private queryTimes = new Map<string, number[]>();

  startQuery(queryName: string): () => void {
    const startTime = Date.now();

    return () => {
      const duration = Date.now() - startTime;

      if (!this.queryTimes.has(queryName)) {
        this.queryTimes.set(queryName, []);
      }

      const times = this.queryTimes.get(queryName)!;
      times.push(duration);

      // 只保留最近100次查询记录
      if (times.length > 100) {
        times.shift();
      }

      // 记录慢查询
      if (duration > 1000) {
        console.warn(`慢查询警告 [${queryName}]: ${duration}ms`);
      }
    };
  }

  getQueryStats(queryName: string) {
    const times = this.queryTimes.get(queryName) || [];

    if (times.length === 0) {
      return null;
    }

    const avg = times.reduce((a, b) => a + b, 0) / times.length;
    const min = Math.min(...times);
    const max = Math.max(...times);

    return {
      queryName,
      count: times.length,
      avgTime: Math.round(avg),
      minTime: min,
      maxTime: max,
      lastTime: times[times.length - 1],
    };
  }

  getAllStats() {
    return Array.from(this.queryTimes.entries()).map(([name]) => this.getQueryStats(name));
  }
}

// 导出单例实例
export const batchQueryOptimizer = new BatchQueryOptimizer();
export const queryPerformanceMonitor = new QueryPerformanceMonitor();

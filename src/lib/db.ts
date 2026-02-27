// ✅ src/lib/db.ts
// src/lib/db.ts

import mysql from "mysql2/promise";
type Pool = mysql.Pool;

declare global {
  var __mysqlPool: Pool | undefined;
}

function readDbConfigFromDatabaseUrl() {
  const raw = process.env.DATABASE_URL || "";
  if (!raw) return null;
  try {
    const url = new URL(raw);
    if (!url.protocol.startsWith("mysql")) return null;
    return {
      host: url.hostname || undefined,
      port: url.port ? Number(url.port) : undefined,
      user: decodeURIComponent(url.username || ""),
      password: decodeURIComponent(url.password || ""),
      database: url.pathname ? decodeURIComponent(url.pathname.replace(/^\//, "")) : undefined,
    };
  } catch {
    return null;
  }
}

function createPool(): Pool {
  const fromUrl = readDbConfigFromDatabaseUrl();
  const host = process.env.DB_HOST || fromUrl?.host || "127.0.0.1";
  const port = Number(process.env.DB_PORT || fromUrl?.port || 3306);
  const user = process.env.DB_USER || fromUrl?.user || "root";
  const password = process.env.DB_PASSWORD || fromUrl?.password || "";
  const database = process.env.DB_NAME || fromUrl?.database || undefined;

  return mysql.createPool({
    host,
    port,
    user,
    password,
    database,
    // ✅ 关键：连接池参数（防止连接爆炸）
    waitForConnections: true,
    connectionLimit: Number(process.env.DB_POOL_LIMIT || 10), // 10够用
    queueLimit: 0,

    // ✅ 更稳（可选）
    enableKeepAlive: true,
    keepAliveInitialDelay: 0,
  });
}

const pool: Pool = globalThis.__mysqlPool ?? createPool();

// ✅ dev 模式要缓存到 global，避免热更新重复创建 pool
if (process.env.NODE_ENV !== "production") {
  globalThis.__mysqlPool = pool;
}

// 兼容你现有代码：getDB() 返回一个带 query/execute 的对象
export async function getDB() {
  return pool;
}

// 如果你以后需要事务：
// const conn = await getDBConnection(); try { await conn.beginTransaction(); ...; await conn.commit(); } finally { conn.release(); }
export async function getDBConnection() {
  return pool.getConnection();
}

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

  const pool = mysql.createPool({
    host,
    port,
    user,
    password,
    database,
    timezone: "+08:00",
    // ✅ 关键：连接池参数（防止连接爆炸）
    waitForConnections: true,
    connectionLimit: Number(process.env.DB_POOL_LIMIT || 10), // 10够用
    queueLimit: 0,

    // ✅ 更稳（可选）
    enableKeepAlive: true,
    keepAliveInitialDelay: 0,
  });

  const eventedPool = pool as unknown as {
    on?: (
      event: "connection",
      listener: (connection: {
        query: (sql: string, callback?: (error: unknown) => void) => void;
      }) => void
    ) => void;
  };
  eventedPool.on?.("connection", (connection) => {
    connection.query("SET time_zone = '+08:00'", (error) => {
      if (error) console.warn("MySQL session time_zone set failed:", error);
    });
  });

  return pool;
}

let pool: Pool = globalThis.__mysqlPool ?? createPool();

// ✅ dev 模式要缓存到 global，避免热更新重复创建 pool
if (process.env.NODE_ENV !== "production") {
  globalThis.__mysqlPool = pool;
}

export function isRecoverableMysqlPoolError(error: unknown) {
  const code =
    typeof error === "object" && error !== null && "code" in error
      ? String((error as { code?: unknown }).code || "")
      : "";
  const message = error instanceof Error ? error.message : String(error || "");
  const target = `${code} ${message}`;

  return /got packets out of order|packets out of order|PROTOCOL_|ECONNRESET|EPIPE|ETIMEDOUT/i.test(
    target
  );
}

export async function resetDBPool() {
  const oldPool = pool;
  pool = createPool();

  if (process.env.NODE_ENV !== "production") {
    globalThis.__mysqlPool = pool;
  }

  try {
    await oldPool.end();
  } catch (error) {
    if (!isRecoverableMysqlPoolError(error)) {
      console.warn("MySQL pool close failed:", error);
    }
  }

  return pool;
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

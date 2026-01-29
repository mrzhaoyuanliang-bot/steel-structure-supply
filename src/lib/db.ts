// ✅ src/lib/db.ts
// src/lib/db.ts

import mysql from "mysql2/promise";
type Pool = mysql.Pool;

declare global {
  var __mysqlPool: Pool | undefined;
}

function createPool(): Pool {
  const host = process.env.DB_HOST || "127.0.0.1";
  const user = process.env.DB_USER || "root";
  const password = process.env.DB_PASSWORD || "";
  const database = process.env.DB_NAME || undefined;

  return mysql.createPool({
    host,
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

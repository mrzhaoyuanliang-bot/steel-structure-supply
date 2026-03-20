import type { PoolConnection, RowDataPacket } from "mysql2/promise";
import { getDB, getDBConnection } from "@/lib/db";

export type FavoriteListSummary = {
  id: number;
  name: string;
  createdAt: string;
  updatedAt: string;
  itemCount: number;
};

export type FavoriteListDetail = FavoriteListSummary & {
  userId: number;
};

export type FavoriteListItemRow = {
  id: number;
  productId: number;
  userId: string;
  key: string;
  specification: string | null;
  thickness: string | null;
  createdAt: string;
  productName: string | null;
  slug: string | null;
  productType: string | null;
};

type FavoriteListRow = RowDataPacket & {
  id: number;
  userId: number;
  name: string;
  createdAt: Date | string;
  updatedAt: Date | string;
  itemCount?: number;
};

type FavoriteListItemDbRow = RowDataPacket & {
  id: number;
  productId: number;
  key: string;
  specification: string | null;
  thickness: string | null;
  createdAt: Date | string;
  productName: string | null;
  slug: string | null;
  productType: string | null;
};

type CurrentFavoriteRow = RowDataPacket & {
  productId: number;
  key: string;
  specification: string | null;
  thickness: string | null;
};

function toIsoString(value: Date | string) {
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? new Date().toISOString() : date.toISOString();
}

function mapSummary(row: FavoriteListRow): FavoriteListSummary {
  return {
    id: Number(row.id),
    name: String(row.name || "").trim(),
    createdAt: toIsoString(row.createdAt),
    updatedAt: toIsoString(row.updatedAt),
    itemCount: Number(row.itemCount || 0),
  };
}

export async function listFavoriteListsByUser(userId: number): Promise<FavoriteListSummary[]> {
  const db = await getDB();
  const [rows] = await db.query<FavoriteListRow[]>(
    `
      SELECT
        l.id,
        l.userId,
        l.name,
        l.createdAt,
        l.updatedAt,
        COUNT(i.id) AS itemCount
      FROM favorite_lists l
      LEFT JOIN favorite_list_items i
        ON i.listId = l.id
      WHERE l.userId = ?
      GROUP BY l.id, l.userId, l.name, l.createdAt, l.updatedAt
      ORDER BY l.updatedAt DESC, l.id DESC
    `,
    [userId]
  );

  return rows.map(mapSummary);
}

export async function findFavoriteListById(
  userId: number,
  listId: number
): Promise<FavoriteListDetail | null> {
  const db = await getDB();
  const [rows] = await db.query<FavoriteListRow[]>(
    `
      SELECT
        l.id,
        l.userId,
        l.name,
        l.createdAt,
        l.updatedAt,
        COUNT(i.id) AS itemCount
      FROM favorite_lists l
      LEFT JOIN favorite_list_items i
        ON i.listId = l.id
      WHERE l.userId = ?
        AND l.id = ?
      GROUP BY l.id, l.userId, l.name, l.createdAt, l.updatedAt
      LIMIT 1
    `,
    [userId, listId]
  );

  const row = rows[0];
  if (!row) return null;

  return {
    userId: Number(row.userId),
    ...mapSummary(row),
  };
}

export async function listFavoriteListItems(
  userId: number,
  listId: number
): Promise<{ list: FavoriteListDetail | null; items: FavoriteListItemRow[] }> {
  const list = await findFavoriteListById(userId, listId);
  if (!list) {
    return { list: null, items: [] };
  }

  const db = await getDB();
  const [rows] = await db.query<FavoriteListItemDbRow[]>(
    `
      SELECT
        i.id,
        i.productId,
        i.key,
        i.specification,
        i.thickness,
        i.createdAt,
        p.name AS productName,
        p.slug AS slug,
        p.productType AS productType
      FROM favorite_list_items i
      INNER JOIN favorite_lists l
        ON l.id = i.listId
      LEFT JOIN product p
        ON p.id = i.productId
      WHERE l.userId = ?
        AND i.listId = ?
      ORDER BY i.createdAt DESC, i.id DESC
    `,
    [userId, listId]
  );

  return {
    list,
    items: rows.map((row) => ({
      id: Number(row.id),
      productId: Number(row.productId),
      userId: String(userId),
      key: String(row.key || "").trim(),
      specification: row.specification ? String(row.specification) : null,
      thickness: row.thickness ? String(row.thickness) : null,
      createdAt: toIsoString(row.createdAt),
      productName: row.productName ? String(row.productName) : null,
      slug: row.slug ? String(row.slug) : null,
      productType: row.productType ? String(row.productType) : null,
    })),
  };
}

export async function createFavoriteList(userId: number, name: string) {
  const normalizedName = String(name || "").trim();
  if (!normalizedName) {
    throw new Error("清单名称不能为空");
  }

  const db = await getDB();
  const [result] = await db.query(
    `
      INSERT INTO favorite_lists (userId, name, createdAt, updatedAt)
      VALUES (?, ?, NOW(), NOW())
    `,
    [userId, normalizedName]
  );

  const listId = Number((result as { insertId?: number }).insertId || 0);
  if (!Number.isInteger(listId) || listId <= 0) {
    throw new Error("创建清单失败");
  }

  return findFavoriteListById(userId, listId);
}

async function readCurrentFavorites(conn: PoolConnection, userId: number) {
  const [rows] = await conn.query<CurrentFavoriteRow[]>(
    `
      SELECT productId, \`key\`, specification, thickness
      FROM favorites
      WHERE userId = ?
      ORDER BY createdAt DESC, id DESC
    `,
    [String(userId)]
  );

  return rows;
}

export async function overwriteFavoriteListWithCurrentFavorites(params: {
  userId: number;
  listId?: number | null;
  name?: string | null;
}) {
  const userId = Number(params.userId);
  const targetListId = Number(params.listId || 0);
  const targetName = String(params.name || "").trim();

  const conn = await getDBConnection();

  try {
    await conn.beginTransaction();

    const favorites = await readCurrentFavorites(conn, userId);
    if (!favorites.length) {
      throw new Error("当前收藏为空，无法保存清单");
    }

    let listId = targetListId;

    if (listId > 0) {
      const [rows] = await conn.query<FavoriteListRow[]>(
        `
          SELECT id, userId, name, createdAt, updatedAt
          FROM favorite_lists
          WHERE id = ?
            AND userId = ?
          LIMIT 1
        `,
        [listId, userId]
      );

      if (!rows[0]) {
        throw new Error("清单不存在");
      }

      if (targetName) {
        await conn.query(
          `
            UPDATE favorite_lists
            SET name = ?, updatedAt = NOW()
            WHERE id = ?
              AND userId = ?
          `,
          [targetName, listId, userId]
        );
      }
    } else {
      if (!targetName) {
        throw new Error("请选择清单或输入新清单名称");
      }

      const [result] = await conn.query(
        `
          INSERT INTO favorite_lists (userId, name, createdAt, updatedAt)
          VALUES (?, ?, NOW(), NOW())
        `,
        [userId, targetName]
      );
      listId = Number((result as { insertId?: number }).insertId || 0);
      if (!Number.isInteger(listId) || listId <= 0) {
        throw new Error("创建清单失败");
      }
    }

    await conn.query("DELETE FROM favorite_list_items WHERE listId = ?", [listId]);

    const uniqueFavorites = Array.from(
      new Map(
        favorites.map((item) => [
          String(item.key || "").trim(),
          {
            productId: Number(item.productId),
            key: String(item.key || "").trim(),
            specification: item.specification ? String(item.specification) : null,
            thickness: item.thickness ? String(item.thickness) : null,
          },
        ])
      ).values()
    ).filter((item) => item.key);

    if (uniqueFavorites.length) {
      const placeholders = uniqueFavorites.map(() => "(?, ?, ?, ?, ?, NOW())").join(", ");
      const values = uniqueFavorites.flatMap((item) => [
        listId,
        item.productId,
        item.key,
        item.specification,
        item.thickness,
      ]);

      await conn.query(
        `
          INSERT INTO favorite_list_items (listId, productId, \`key\`, specification, thickness, createdAt)
          VALUES ${placeholders}
        `,
        values
      );
    }

    await conn.query("UPDATE favorite_lists SET updatedAt = NOW() WHERE id = ?", [listId]);

    await conn.commit();

    const list = await findFavoriteListById(userId, listId);
    if (!list) {
      throw new Error("保存清单失败");
    }

    return list;
  } catch (error) {
    await conn.rollback();
    throw error;
  } finally {
    conn.release();
  }
}

import { prisma } from "@/lib/prisma";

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

function toIsoString(value: Date | string) {
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? new Date().toISOString() : date.toISOString();
}

function mapSummary(row: {
  id: number;
  userId: number;
  name: string;
  createdAt: Date;
  updatedAt: Date;
  _count?: { items?: number };
}): FavoriteListDetail {
  return {
    id: row.id,
    userId: row.userId,
    name: String(row.name || "").trim(),
    createdAt: toIsoString(row.createdAt),
    updatedAt: toIsoString(row.updatedAt),
    itemCount: Number(row._count?.items || 0),
  };
}

export async function listFavoriteListsByUser(userId: number): Promise<FavoriteListSummary[]> {
  const rows = await prisma.favoriteList.findMany({
    where: { userId },
    orderBy: [{ updatedAt: "desc" }, { id: "desc" }],
    include: {
      _count: {
        select: { items: true },
      },
    },
  });

  return rows.map((row) => mapSummary(row));
}

export async function findFavoriteListById(
  userId: number,
  listId: number
): Promise<FavoriteListDetail | null> {
  const row = await prisma.favoriteList.findFirst({
    where: {
      id: listId,
      userId,
    },
    include: {
      _count: {
        select: { items: true },
      },
    },
  });

  return row ? mapSummary(row) : null;
}

export async function listFavoriteListItems(
  userId: number,
  listId: number
): Promise<{ list: FavoriteListDetail | null; items: FavoriteListItemRow[] }> {
  const list = await findFavoriteListById(userId, listId);
  if (!list) {
    return { list: null, items: [] };
  }

  const rows = await prisma.favoriteListItem.findMany({
    where: { listId },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    include: {
      product: {
        select: {
          name: true,
          slug: true,
          productType: true,
        },
      },
    },
  });

  return {
    list,
    items: rows.map((row) => ({
      id: row.id,
      productId: row.productId,
      userId: String(userId),
      key: String(row.key || "").trim(),
      specification: row.specification ? String(row.specification) : null,
      thickness: row.thickness ? String(row.thickness) : null,
      createdAt: toIsoString(row.createdAt),
      productName: row.product?.name || null,
      slug: row.product?.slug || null,
      productType: row.product?.productType || null,
    })),
  };
}

export async function createFavoriteList(userId: number, name: string) {
  const normalizedName = String(name || "").trim();
  if (!normalizedName) {
    throw new Error("清单名称不能为空");
  }

  const existing = await prisma.favoriteList.findFirst({
    where: {
      userId,
      name: normalizedName,
    },
    select: { id: true },
  });

  if (existing) {
    throw new Error("清单名称已存在，请换一个名称");
  }

  const row = await prisma.favoriteList.create({
    data: {
      userId,
      name: normalizedName,
    },
    include: {
      _count: {
        select: { items: true },
      },
    },
  });

  return mapSummary(row);
}

export async function deleteFavoriteList(userId: number, listId: number) {
  const target = await prisma.favoriteList.findFirst({
    where: {
      id: listId,
      userId,
    },
    select: {
      id: true,
    },
  });

  if (!target) {
    throw new Error("清单不存在");
  }

  await prisma.favoriteList.delete({
    where: {
      id: listId,
    },
  });

  return { id: listId };
}

export async function overwriteFavoriteListWithCurrentFavorites(params: {
  userId: number;
  listId?: number | null;
  name?: string | null;
}) {
  const userId = Number(params.userId);
  const targetListId = Number(params.listId || 0);
  const targetName = String(params.name || "").trim();

  const favorites = await prisma.favorite.findMany({
    where: { userId: String(userId) },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    select: {
      productId: true,
      key: true,
      specification: true,
      thickness: true,
    },
  });

  if (!favorites.length) {
    throw new Error("当前收藏为空，无法保存清单");
  }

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

  const list = await prisma.$transaction(async (tx) => {
    let listId = targetListId;

    if (listId > 0) {
      const existing = await tx.favoriteList.findFirst({
        where: { id: listId, userId },
        select: { id: true },
      });

      if (!existing) {
        throw new Error("清单不存在");
      }

      if (targetName) {
        await tx.favoriteList.update({
          where: { id: listId },
          data: { name: targetName },
        });
      }
    } else {
      if (!targetName) {
        throw new Error("请选择清单或输入新清单名称");
      }

      const existingByName = await tx.favoriteList.findFirst({
        where: {
          userId,
          name: targetName,
        },
        select: { id: true },
      });

      if (existingByName) {
        listId = existingByName.id;
      } else {
        const created = await tx.favoriteList.create({
          data: {
            userId,
            name: targetName,
          },
          select: { id: true },
        });
        listId = created.id;
      }
    }

    await tx.favoriteListItem.deleteMany({
      where: { listId },
    });

    if (uniqueFavorites.length) {
      await tx.favoriteListItem.createMany({
        data: uniqueFavorites.map((item) => ({
          listId,
          productId: item.productId,
          key: item.key,
          specification: item.specification,
          thickness: item.thickness,
        })),
      });
    }

    return tx.favoriteList.findUnique({
      where: { id: listId },
      include: {
        _count: {
          select: { items: true },
        },
      },
    });
  });

  if (!list) {
    throw new Error("保存清单失败");
  }

  return mapSummary(list);
}

import { prisma } from "@/lib/prisma";

export type FavoriteDraftMap = Record<
  string,
  {
    tons: string;
    meters: string;
    pieces: string;
  }
>;

type FavoriteDraftRow = {
  key: string;
  tons: string | null;
  meters: string | null;
  pieces: string | null;
};

export function createFavoriteDraftScopeKey(listId: number | null) {
  return listId ? `list:${listId}` : "favorites";
}

function normalizeDraftMap(value: unknown): FavoriteDraftMap {
  if (!value || typeof value !== "object") return {};

  return Object.fromEntries(
    Object.entries(value as Record<string, unknown>).map(([key, item]) => {
      const record = item && typeof item === "object" ? (item as Record<string, unknown>) : {};
      return [
        String(key),
        {
          tons: String(record.tons ?? ""),
          meters: String(record.meters ?? ""),
          pieces: String(record.pieces ?? ""),
        },
      ];
    })
  );
}

function compactDraftMap(drafts: unknown) {
  return Object.fromEntries(
    Object.entries(normalizeDraftMap(drafts)).filter(([, draft]) =>
      Boolean(
        String(draft.tons || "").trim() ||
        String(draft.meters || "").trim() ||
        String(draft.pieces || "").trim()
      )
    )
  ) as FavoriteDraftMap;
}

export async function getFavoriteDrafts(
  userId: number,
  listId: number | null
): Promise<FavoriteDraftMap> {
  const scopeKey = createFavoriteDraftScopeKey(listId);
  const rows = (await prisma.$queryRawUnsafe(
    `
      SELECT \`key\`, tons, meters, pieces
      FROM favorite_quantity_draft
      WHERE userId = ?
        AND scopeKey = ?
    `,
    userId,
    scopeKey
  )) as FavoriteDraftRow[];

  return Object.fromEntries(
    rows.map((row) => [
      String(row.key || "").trim(),
      {
        tons: String(row.tons ?? ""),
        meters: String(row.meters ?? ""),
        pieces: String(row.pieces ?? ""),
      },
    ])
  );
}

export async function replaceFavoriteDrafts(
  userId: number,
  listId: number | null,
  drafts: unknown
) {
  const scopeKey = createFavoriteDraftScopeKey(listId);
  const compacted = compactDraftMap(drafts);

  await prisma.$transaction(async (tx) => {
    await tx.$executeRawUnsafe(
      `
        DELETE FROM favorite_quantity_draft
        WHERE userId = ?
          AND scopeKey = ?
      `,
      userId,
      scopeKey
    );

    for (const [key, draft] of Object.entries(compacted)) {
      await tx.$executeRawUnsafe(
        `
          INSERT INTO favorite_quantity_draft
            (userId, scopeKey, \`key\`, tons, meters, pieces, createdAt, updatedAt)
          VALUES
            (?, ?, ?, ?, ?, ?, NOW(), NOW())
        `,
        userId,
        scopeKey,
        key,
        draft.tons || null,
        draft.meters || null,
        draft.pieces || null
      );
    }
  });

  return compacted;
}

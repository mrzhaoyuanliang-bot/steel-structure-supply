export interface FavoriteItem {
  name: string;
  size: string;
  price: string;
  material: string;
  standard: string;
  origin: string;
}

const FAVORITE_KEY = "steelxintong_favorites";

// ✅ 获取收藏
export function getFavorites(): FavoriteItem[] {
  if (typeof window === "undefined") return [];
  const data = localStorage.getItem(FAVORITE_KEY);
  return data ? JSON.parse(data) : [];
}

// ✅ 判断是否已收藏
export function isFavorited(item: FavoriteItem): boolean {
  const favorites = getFavorites();
  return favorites.some(
    (f) => f.name === item.name && f.size === item.size && f.price === item.price
  );
}

// ✅ 切换收藏状态
export function toggleFavorite(item: FavoriteItem) {
  const favorites = getFavorites();
  const exists = favorites.find(
    (f) => f.name === item.name && f.size === item.size && f.price === item.price
  );
  let updated;
  if (exists) {
    updated = favorites.filter(
      (f) => !(f.name === item.name && f.size === item.size && f.price === item.price)
    );
  } else {
    updated = [...favorites, item];
  }
  localStorage.setItem(FAVORITE_KEY, JSON.stringify(updated));
  return updated;
}

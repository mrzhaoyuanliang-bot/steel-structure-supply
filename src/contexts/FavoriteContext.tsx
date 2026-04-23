// 收藏状态管理 Context 和 Hook
"use client";

import React, {
  createContext,
  useContext,
  useReducer,
  useCallback,
  useEffect,
  ReactNode,
} from "react";
import { FavoriteItem } from "@/types/common";

/**
 * 收藏状态类型定义
 */
export interface FavoriteState {
  // 收藏数据映射 key -> boolean (是否收藏)
  favorites: Map<string, boolean>;

  // 收藏详细信息映射 key -> FavoriteItem
  favoriteDetails: Map<string, FavoriteItem>;

  // 加载状态
  loading: boolean;

  // 错误状态
  error: string | null;

  // 批量操作状态
  batchLoading: boolean;

  // 最后更新时间
  lastUpdated: number | null;
}

/**
 * 收藏动作类型
 */
export type FavoriteAction =
  | { type: "SET_LOADING"; payload: boolean }
  | { type: "SET_BATCH_LOADING"; payload: boolean }
  | { type: "SET_ERROR"; payload: string | null }
  | { type: "SET_FAVORITE"; payload: { key: string; isFavorite: boolean } }
  | { type: "SET_FAVORITES"; payload: Map<string, boolean> }
  | { type: "SET_FAVORITE_DETAILS"; payload: Map<string, FavoriteItem> }
  | { type: "ADD_FAVORITE_DETAIL"; payload: FavoriteItem }
  | { type: "REMOVE_FAVORITE_DETAIL"; payload: string }
  | { type: "CLEAR_FAVORITES" }
  | { type: "BATCH_UPDATE_FAVORITES"; payload: Array<{ key: string; isFavorite: boolean }> }
  | { type: "SET_LAST_UPDATED"; payload: number };

/**
 * 收藏状态 Reducer
 */
function favoriteReducer(state: FavoriteState, action: FavoriteAction): FavoriteState {
  switch (action.type) {
    case "SET_LOADING":
      return { ...state, loading: action.payload };

    case "SET_BATCH_LOADING":
      return { ...state, batchLoading: action.payload };

    case "SET_ERROR":
      return { ...state, error: action.payload };

    case "SET_FAVORITE":
      const newFavorites = new Map(state.favorites);
      newFavorites.set(action.payload.key, action.payload.isFavorite);
      return { ...state, favorites: newFavorites };

    case "SET_FAVORITES":
      return { ...state, favorites: new Map(action.payload) };

    case "SET_FAVORITE_DETAILS":
      return { ...state, favoriteDetails: new Map(action.payload) };

    case "ADD_FAVORITE_DETAIL":
      const newDetails = new Map(state.favoriteDetails);
      newDetails.set(action.payload.spec || action.payload.id?.toString(), action.payload);
      return { ...state, favoriteDetails: newDetails };

    case "REMOVE_FAVORITE_DETAIL":
      const detailsWithoutRemoved = new Map(state.favoriteDetails);
      detailsWithoutRemoved.delete(action.payload);
      return { ...state, favoriteDetails: detailsWithoutRemoved };

    case "CLEAR_FAVORITES":
      return {
        ...state,
        favorites: new Map(),
        favoriteDetails: new Map(),
        lastUpdated: null,
      };

    case "BATCH_UPDATE_FAVORITES":
      const batchUpdated = new Map(state.favorites);
      action.payload.forEach(({ key, isFavorite }) => {
        batchUpdated.set(key, isFavorite);
      });
      return { ...state, favorites: batchUpdated };

    case "SET_LAST_UPDATED":
      return { ...state, lastUpdated: action.payload };

    default:
      return state;
  }
}

/**
 * 收藏 Context
 */
const FavoriteContext = createContext<{
  state: FavoriteState;
  dispatch: React.Dispatch<FavoriteAction>;
} | null>(null);

/**
 * 收藏 Provider 组件属性
 */
interface FavoriteProviderProps {
  children: ReactNode;
  userId?: string;
}

/**
 * 收藏状态 Provider
 */
export function FavoriteProvider({ children, userId }: FavoriteProviderProps) {
  const [state, dispatch] = useReducer(favoriteReducer, {
    favorites: new Map(),
    favoriteDetails: new Map(),
    loading: false,
    error: null,
    batchLoading: false,
    lastUpdated: null,
  });

  // 用户变化时清空收藏状态
  useEffect(() => {
    dispatch({ type: "CLEAR_FAVORITES" });
  }, [userId]);

  return (
    <FavoriteContext.Provider value={{ state, dispatch }}>{children}</FavoriteContext.Provider>
  );
}

/**
 * 获取收藏状态和操作的 Hook
 */
export function useFavorites() {
  const context = useContext(FavoriteContext);

  if (!context) {
    throw new Error("useFavorites must be used within a FavoriteProvider");
  }

  const { state, dispatch } = context;

  // 检查单个收藏状态
  const isFavorite = useCallback(
    (key: string): boolean => {
      return state.favorites.get(key) ?? false;
    },
    [state.favorites]
  );

  // 获取收藏详情
  const getFavoriteDetail = useCallback(
    (key: string): FavoriteItem | undefined => {
      return state.favoriteDetails.get(key);
    },
    [state.favoriteDetails]
  );

  // 设置收藏状态
  const setFavorite = useCallback(
    (key: string, isFavorite: boolean) => {
      dispatch({ type: "SET_FAVORITE", payload: { key, isFavorite } });
    },
    [dispatch]
  );

  // 批量设置收藏状态
  const batchSetFavorites = useCallback(
    (updates: Array<{ key: string; isFavorite: boolean }>) => {
      dispatch({ type: "BATCH_UPDATE_FAVORITES", payload: updates });
    },
    [dispatch]
  );

  // 设置加载状态
  const setLoading = useCallback(
    (loading: boolean) => {
      dispatch({ type: "SET_LOADING", payload: loading });
    },
    [dispatch]
  );

  // 设置批量加载状态
  const setBatchLoading = useCallback(
    (loading: boolean) => {
      dispatch({ type: "SET_BATCH_LOADING", payload: loading });
    },
    [dispatch]
  );

  // 设置错误状态
  const setError = useCallback(
    (error: string | null) => {
      dispatch({ type: "SET_ERROR", payload: error });
    },
    [dispatch]
  );

  // 添加收藏详情
  const addFavoriteDetail = useCallback(
    (detail: FavoriteItem) => {
      dispatch({ type: "ADD_FAVORITE_DETAIL", payload: detail });
    },
    [dispatch]
  );

  // 移除收藏详情
  const removeFavoriteDetail = useCallback(
    (key: string) => {
      dispatch({ type: "REMOVE_FAVORITE_DETAIL", payload: key });
    },
    [dispatch]
  );

  // 清空收藏
  const clearFavorites = useCallback(() => {
    dispatch({ type: "CLEAR_FAVORITES" });
  }, [dispatch]);

  // 更新最后更新时间
  const updateLastUpdated = useCallback(() => {
    dispatch({ type: "SET_LAST_UPDATED", payload: Date.now() });
  }, [dispatch]);

  return {
    // 状态
    state,

    // 查询方法
    isFavorite,
    getFavoriteDetail,
    favoriteCount: state.favorites.size,
    isLoading: state.loading,
    isBatchLoading: state.batchLoading,
    error: state.error,
    lastUpdated: state.lastUpdated,

    // 操作方法
    setFavorite,
    batchSetFavorites,
    setLoading,
    setBatchLoading,
    setError,
    addFavoriteDetail,
    removeFavoriteDetail,
    clearFavorites,
    updateLastUpdated,
  };
}

/**
 * 收藏同步 Hook
 */
export function useFavoriteSync(userId?: string) {
  const { state, setLoading, setError, batchSetFavorites, updateLastUpdated } = useFavorites();

  // 从服务器同步收藏状态
  const syncFavorites = useCallback(async () => {
    if (!userId) return;

    setLoading(true);
    setError(null);

    try {
      const response = await fetch("/api/favorites/list");

      if (!response.ok) {
        throw new Error(`同步收藏失败: ${response.statusText}`);
      }

      const data = await response.json();

      if (isOkResponse(data)) {
        // 批量更新收藏状态
        const updates = extractItems(data.items).map((item) => ({
          key: item.key,
          isFavorite: true,
        }));

        batchSetFavorites(updates);
        updateLastUpdated();
      } else {
        throw new Error(isMessageResponse(data) ? data.msg || "同步收藏失败" : "同步收藏失败");
      }
    } catch (error) {
      console.error("收藏同步失败:", error);
      setError(error instanceof Error ? error.message : "同步收藏失败");
    } finally {
      setLoading(false);
    }
  }, [userId, setLoading, setError, batchSetFavorites, updateLastUpdated]);

  // 切换收藏状态
  const toggleFavorite = useCallback(
    async (key: string, productId?: number) => {
      if (!userId) {
        setError("请先登录");
        return false;
      }

      const currentStatus = state.favorites.get(key) ?? false;

      // 乐观更新
      batchSetFavorites([{ key, isFavorite: !currentStatus }]);

      try {
        const response = await fetch("/api/favorites/toggle", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            key,
            productId: productId || 0,
          }),
        });

        const data = await response.json();

        if (!data.ok) {
          // 回滚乐观更新
          batchSetFavorites([{ key, isFavorite: currentStatus }]);
          throw new Error(data.msg || "操作失败");
        }

        updateLastUpdated();
        return !currentStatus; // 返回新的收藏状态
      } catch (error) {
        console.error("切换收藏状态失败:", error);
        setError(error instanceof Error ? error.message : "操作失败");
        return false;
      }
    },
    [userId, state.favorites, batchSetFavorites, setError, updateLastUpdated]
  );

  // 批量检查收藏状态
  const batchCheckFavorites = useCallback(
    async (keys: string[]) => {
      if (!userId || keys.length === 0) return;

      try {
        const response = await fetch("/api/favorites/batch-check", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ keys }),
        });

        if (!response.ok) return;

        const data = await response.json();

        if (isOkResponse(data)) {
          const updates = extractResults(data.results).map((result) => ({
            key: result.key,
            isFavorite: result.favorited,
          }));

          batchSetFavorites(updates);
        }
      } catch (error) {
        console.error("批量检查收藏状态失败:", error);
      }
    },
    [userId, batchSetFavorites]
  );

  return {
    syncFavorites,
    toggleFavorite,
    batchCheckFavorites,
  };
}

/**
 * 收藏缓存 Hook
 */
export function useFavoriteCache() {
  const { state } = useFavorites();

  // 缓存收藏状态到 localStorage
  const cacheFavorites = useCallback(() => {
    try {
      const cacheData = {
        favorites: Array.from(state.favorites.entries()),
        favoriteDetails: Array.from(state.favoriteDetails.entries()),
        lastUpdated: state.lastUpdated,
      };

      localStorage.setItem("favorites_cache", JSON.stringify(cacheData));
    } catch (error) {
      console.error("缓存收藏状态失败:", error);
    }
  }, [state]);

  // 从 localStorage 恢复收藏状态
  const restoreFavorites = useCallback(() => {
    try {
      const cached = localStorage.getItem("favorites_cache");

      if (!cached) return false;

      const cacheData = JSON.parse(cached);
      const cacheAge = Date.now() - (cacheData.lastUpdated || 0);

      // 缓存有效期为 30 分钟
      if (cacheAge > 30 * 60 * 1000) {
        localStorage.removeItem("favorites_cache");
        return false;
      }

      return cacheData;
    } catch (error) {
      console.error("恢复收藏状态失败:", error);
      return null;
    }
  }, []);

  // 清理缓存
  const clearCache = useCallback(() => {
    try {
      localStorage.removeItem("favorites_cache");
    } catch (error) {
      console.error("清理收藏缓存失败:", error);
    }
  }, []);

  return {
    cacheFavorites,
    restoreFavorites,
    clearCache,
  };
}

type FavoritesListItem = {
  key: string;
};

type FavoritesCheckItem = {
  key: string;
  favorited: boolean;
};

function isObjectRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isOkResponse(
  value: unknown
): value is { ok: boolean; items?: unknown; results?: unknown } {
  return isObjectRecord(value) && value.ok === true;
}

function isMessageResponse(value: unknown): value is { msg?: string } {
  return isObjectRecord(value) && "msg" in value;
}

function extractItems(value: unknown): FavoritesListItem[] {
  if (!Array.isArray(value)) return [];
  return value
    .map((item) => (isObjectRecord(item) ? item : null))
    .filter((item): item is Record<string, unknown> => item !== null)
    .map((item) => ({ key: typeof item.key === "string" ? item.key : "" }))
    .filter((item) => item.key.length > 0);
}

function extractResults(value: unknown): FavoritesCheckItem[] {
  if (!Array.isArray(value)) return [];
  return value
    .map((item) => (isObjectRecord(item) ? item : null))
    .filter((item): item is Record<string, unknown> => item !== null)
    .map((item) => ({
      key: typeof item.key === "string" ? item.key : "",
      favorited: typeof item.favorited === "boolean" ? item.favorited : false,
    }))
    .filter((item) => item.key.length > 0);
}

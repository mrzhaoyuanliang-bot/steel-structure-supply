// src/hooks/useAuth.ts
"use client";
import { useEffect, useState } from "react";

export function useAuth() {
  const [user, setUser] = useState<Record<string, unknown> | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch("/api/auth/me")
      .then((res) => {
        if (res.status === 401) return null;
        return res.json().catch(() => null);
      })
      .then((data: unknown) => {
        if (isAuthResponse(data)) {
          setUser(data.user ?? null);
        }
      })
      .finally(() => setLoading(false));
  }, []);

  return { user, setUser, loading };
}

type AuthResponse = {
  ok?: boolean;
  user?: Record<string, unknown> | null;
};

function isAuthResponse(value: unknown): value is AuthResponse {
  return typeof value === "object" && value !== null && "ok" in value;
}

"use client";

import { useQuery } from "@tanstack/react-query";

import type { AuthUser } from "../types";

export const SESSION_QUERY_KEY = ["session"] as const;

export const useSessionUser = () =>
  useQuery({
    queryKey: SESSION_QUERY_KEY,
    queryFn: async (): Promise<AuthUser | null> => {
      const response = await fetch("/api/session", { cache: "no-store" });
      if (!response.ok) {
        return null;
      }
      const { user } = (await response.json()) as { user: AuthUser | null };
      return user;
    },
  });

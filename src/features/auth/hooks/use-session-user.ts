"use client";

import { useQuery } from "@tanstack/react-query";

import { QUERY_KEYS } from "~/constants/query-keys";
import type { AuthUser } from "~/domain/auth";

export const useSessionUser = () =>
  useQuery({
    queryKey: QUERY_KEYS.session,
    queryFn: async (): Promise<AuthUser | null> => {
      const response = await fetch("/api/session", { cache: "no-store" });
      if (!response.ok) {
        return null;
      }
      const { user } = (await response.json()) as { user: AuthUser | null };
      return user;
    },
  });

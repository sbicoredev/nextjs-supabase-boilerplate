"use client";

import { useQuery } from "@tanstack/react-query";

import { QUERY_KEYS } from "~/constants/query-keys";
import type { DeviceSession } from "~/domain/session";
import { fetchJson } from "~/lib/fetch-json";

/** A plain GET (cacheable by the browser's rules, not serialized like a Server Action). */
export const useListSessions = () =>
  useQuery({
    queryKey: QUERY_KEYS.sessions,
    queryFn: () => fetchJson<DeviceSession[]>("/api/sessions"),
  });

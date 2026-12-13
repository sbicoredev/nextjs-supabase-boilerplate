"use client";

import { useQuery } from "@tanstack/react-query";

import { listSessionsAction } from "../actions/session-action";

export const useListSessions = () =>
  useQuery({
    queryKey: ["sessions"],
    queryFn: async () => {
      const result = await listSessionsAction();
      if (result?.serverError) {
        throw new Error(result.serverError);
      }
      return result?.data ?? [];
    },
  });

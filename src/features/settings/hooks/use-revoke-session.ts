"use client";

import { QUERY_KEYS } from "~/constants/query-keys";
import { useServerAction } from "~/hooks/use-server-action";

import { revokeSessionAction } from "../actions/session-action";

export const useRevokeSession = () =>
  useServerAction(revokeSessionAction, {
    successMessage: "Session terminated.",
    invalidate: [QUERY_KEYS.sessions],
  });

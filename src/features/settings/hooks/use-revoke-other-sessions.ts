"use client";

import { QUERY_KEYS } from "~/constants/query-keys";
import { useServerAction } from "~/hooks/use-server-action";

import { revokeOtherSessionsAction } from "../actions/session-action";

export const useRevokeOtherSessions = () =>
  useServerAction(() => revokeOtherSessionsAction(), {
    successMessage: "All Sessions terminated.",
    invalidate: [QUERY_KEYS.sessions],
  });

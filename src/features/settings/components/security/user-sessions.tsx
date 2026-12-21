"use client";

import { LaptopIcon, Loader2Icon, LogOutIcon, PhoneIcon } from "lucide-react";
import { UAParser } from "ua-parser-js";

import { ButtonSpinner } from "~/components/button-spinner";
import { Badge } from "~/components/ui/badge";
import { Separator } from "~/components/ui/separator";
import { useAuth } from "~/contexts/auth-context";

import { useListSessions } from "../../hooks/use-list-sessions";
import { useRevokeOtherSessions } from "../../hooks/use-revoke-other-sessions";
import { useRevokeSession } from "../../hooks/use-revoke-session";

export const UserSessions = () => {
  const auth = useAuth();
  const { data: sessions, isPending, dataUpdatedAt } = useListSessions();

  const { mutate: revokeOtherSessions, isPending: isTerminatingAll } =
    useRevokeOtherSessions();
  const {
    mutate: revokeSession,
    isPending: isTerminating,
    variables: terminatingVars,
  } = useRevokeSession();

  return (
    <div className="space-y-4">
      {isPending ? (
        <div className="flex min-h-20 items-center justify-center">
          <Loader2Icon className="size-10 animate-spin" />
        </div>
      ) : (
        sessions?.map((session) => {
          const ua = new UAParser(session.userAgent ?? "");
          return (
            <div key={session.id}>
              <div className="flex gap-4">
                {ua.getDevice().type === "mobile" ? (
                  <PhoneIcon className="size-10" />
                ) : (
                  <LaptopIcon className="size-10" />
                )}
                <div className="space-y-1 text-sm text-muted-foreground">
                  <p className="flex gap-2 text-base font-semibold text-foreground">
                    {ua.getOS().name} ({ua.getCPU().toString()})
                    {session.id === auth.session.id && (
                      <Badge>This Device</Badge>
                    )}
                  </p>
                  <p>
                    {ua.getBrowser().name} • {ua.getBrowser().version}
                  </p>
                  <p className="text-xs">
                    {`IP: ${session.ip ?? "Unknown"} · signed in ${new Date(session.createdAt).toDateString()} ${new Date(session.createdAt).toLocaleTimeString()}`}
                  </p>
                </div>
                {session.id !== auth.session.id && (
                  <ButtonSpinner
                    className="ms-auto"
                    onClick={() => revokeSession({ sessionId: session.id })}
                    size="sm"
                    spin={
                      isTerminating && terminatingVars?.sessionId === session.id
                    }
                    variant="destructive"
                  >
                    <LogOutIcon className="me-1 h-4 w-4" />
                    Revoke
                  </ButtonSpinner>
                )}
              </div>
              <Separator className="mt-4" />
            </div>
          );
        })
      )}
      <div className="flex justify-between">
        <p className="text-xs text-muted-foreground">
          Last checked:{" "}
          {dataUpdatedAt ? new Date(dataUpdatedAt).toLocaleTimeString() : "—"}
        </p>
        <ButtonSpinner
          // The current session is always listed, so "others" exist only above 1.
          disabled={(sessions?.length ?? 0) <= 1}
          onClick={() => revokeOtherSessions()}
          size="sm"
          spin={isTerminatingAll}
          variant="destructive"
        >
          Revoke Other Sessions
        </ButtonSpinner>
      </div>
    </div>
  );
};

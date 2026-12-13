import { serverEnv } from "~/env/server";
import { getCurrentSession } from "~/server/auth/get-current-session";
import { getIP } from "~/server/get-ip";
import { getApiRateLimit } from "~/server/rate-limit/policies";
import { rateLimitResponse } from "~/server/rate-limit/respond";
import { AVATAR_BUCKET } from "~/server/storage/avatars";
import { createSessionClient } from "~/server/supabase/clients";

const UUID = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";
const OBJECT_PATH = new RegExp(`^${UUID}/${UUID}\\.(png|jpg|webp)$`, "u");
const CONTENT_TYPES = {
  png: "image/png",
  jpg: "image/jpeg",
  webp: "image/webp",
} as const;

const notFound = () => new Response("Not found", { status: 404 });

/** Serves private avatars. Storage RLS decides who may read which object. */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ path: string[] }> }
) {
  const path = (await params).path.join("/");
  const extension = OBJECT_PATH.exec(path)?.[1] as
    | keyof typeof CONTENT_TYPES
    | undefined;
  if (!extension) {
    return notFound();
  }
  // Outside the proxy matcher, so it limits itself. Each request costs a
  // session check, a database query and a Storage download.
  if (serverEnv.RATE_LIMIT_ENABLED) {
    const blocked = await rateLimitResponse(
      getApiRateLimit(),
      `ip:${await getIP()}`
    );
    if (blocked) {
      return blocked;
    }
  }
  const session = await getCurrentSession();
  if (!session) {
    return notFound();
  }
  if (serverEnv.RATE_LIMIT_ENABLED) {
    const blocked = await rateLimitResponse(
      getApiRateLimit(),
      `user:${session.user.id}`
    );
    if (blocked) {
      return blocked;
    }
  }
  const supabase = await createSessionClient();
  const { data, error } = await supabase.storage
    .from(AVATAR_BUCKET)
    .download(path);
  if (error) {
    return notFound();
  }
  return new Response(data, {
    headers: {
      "Content-Type": CONTENT_TYPES[extension],
      // Names are unique per upload, so they can be cached, but only privately.
      "Cache-Control": "private, max-age=3600",
      "X-Content-Type-Options": "nosniff",
      // The stricter Content-Security-Policy for this path is in next.config.ts.
    },
  });
}

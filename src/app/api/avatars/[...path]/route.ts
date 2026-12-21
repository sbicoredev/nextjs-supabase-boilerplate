import { apiRoute } from "~/server/api/api-route";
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

type Context = { params: Promise<{ path: string[] }> };

/** The object path and its file type, or null when it is not an avatar path. */
async function parseAvatarPath({ params }: Context) {
  const path = (await params).path.join("/");
  const extension = OBJECT_PATH.exec(path)?.[1] as
    | keyof typeof CONTENT_TYPES
    | undefined;
  return extension ? { path, extension } : null;
}

/** Serves private avatars. Storage RLS decides who may read which object. */
export const GET = apiRoute<Context>(
  {
    auth: "required",
    unauthenticated: notFound,
    // Not an avatar path: no limit, session check or download is spent on it.
    precheck: async ({ ctx }) =>
      (await parseAvatarPath(ctx)) ? null : notFound(),
  },
  async ({ ctx }) => {
    const target = await parseAvatarPath(ctx);
    if (!target) {
      return notFound();
    }
    const supabase = await createSessionClient();
    const { data, error } = await supabase.storage
      .from(AVATAR_BUCKET)
      .download(target.path);
    if (error) {
      return notFound();
    }
    return new Response(data, {
      headers: {
        "Content-Type": CONTENT_TYPES[target.extension],
        // Names are unique per upload, so they can be cached, but only privately.
        "Cache-Control": "private, max-age=3600",
        "X-Content-Type-Options": "nosniff",
        // The stricter Content-Security-Policy for this path is in next.config.ts.
      },
    });
  }
);

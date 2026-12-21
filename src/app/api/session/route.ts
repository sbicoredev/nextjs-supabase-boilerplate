import { apiRoute, privateJson } from "~/server/api/api-route";

/** Lets statically rendered public pages show who is signed in. */
export const GET = apiRoute({ auth: "optional" }, async ({ session }) =>
  privateJson({ user: session?.user ?? null })
);

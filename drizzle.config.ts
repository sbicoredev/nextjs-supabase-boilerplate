import { config } from "dotenv";
import { defineConfig } from "drizzle-kit";

config({ quiet: true });

// Drizzle only WRITES migrations (into the Supabase CLI's folder); the CLI
// applies them: `supabase db reset` locally, `supabase db push` when hosted.
export default defineConfig({
  schema: "./src/server/db/schema.ts",
  out: "./supabase/migrations",
  dialect: "postgresql",
  schemaFilter: ["app"],
  migrations: { prefix: "supabase" },
  dbCredentials: {
    // Only needed by `db:studio`. Migrations use the owner connection.
    url: process.env.DIRECT_URL ?? "",
  },
});

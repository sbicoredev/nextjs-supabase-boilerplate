/**
 * Creates (or promotes) an admin account.
 *
 *   pnpm db:seed                                   # local demo admin
 *   SEED_ADMIN_EMAIL=me@co.com SEED_ADMIN_PASSWORD='...' pnpm db:seed
 *
 * Uses the secret key to create the user and DIRECT_URL (the database owner) to
 * grant the role, which the running app is deliberately unable to do.
 */
import { createClient } from "@supabase/supabase-js";
import { config } from "dotenv";
import { Client } from "pg";

import { resolveDbConfig } from "../src/server/db/ssl";

config({ quiet: true });

const {
  SUPABASE_URL = "",
  SUPABASE_SECRET_KEY = "",
  DIRECT_URL = "",
  DATABASE_SSL,
  DATABASE_CA_CERT,
} = process.env;

const isLocal = /\/\/(127\.0\.0\.1|localhost)[:/]/u.test(SUPABASE_URL);
const email = process.env.SEED_ADMIN_EMAIL ?? "admin@example.com";
const password = process.env.SEED_ADMIN_PASSWORD ?? "Admin123!";

// The default password is public (it's in this file): local stacks only.
if (!(isLocal || process.env.SEED_ADMIN_PASSWORD)) {
  console.error(
    "Refusing to use the default password on a non-local project. Set SEED_ADMIN_EMAIL and SEED_ADMIN_PASSWORD."
  );
  process.exit(1);
}

async function main() {
  const supabase = createClient(SUPABASE_URL, SUPABASE_SECRET_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { error } = await supabase.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { name: "Admin" },
  });
  if (error && error.code !== "email_exists") {
    throw error;
  }

  const db = new Client(
    resolveDbConfig(DIRECT_URL, {
      mode: DATABASE_SSL as "verify" | "disable" | undefined,
      ca: DATABASE_CA_CERT?.replaceAll("\\n", "\n"),
    })
  );
  await db.connect();
  const { rowCount } = await db.query(
    "update app.profiles set role = 'admin' where email = lower($1)",
    [email]
  );
  await db.end();
  if (!rowCount) {
    throw new Error(`No profile for ${email}. Were the migrations applied?`);
  }
  console.log(
    error ? `Promoted ${email} to admin.` : `Created admin ${email}.`
  );
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});

/**
 * Sets the password of the `app_server` database role (migrations create it
 * without one). Reads DIRECT_URL and APP_DB_PASSWORD.
 *
 *   APP_DB_PASSWORD="$(openssl rand -hex 24)" pnpm db:app-password
 */
import { config } from "dotenv";
import { Client } from "pg";

import { resolveDbConfig } from "../src/server/db/ssl";

config({ quiet: true });

const password = process.env.APP_DB_PASSWORD ?? "";
const { DIRECT_URL = "", DATABASE_SSL, DATABASE_CA_CERT } = process.env;

async function main() {
  if (password.length < 16) {
    throw new Error("Set APP_DB_PASSWORD (at least 16 characters).");
  }
  const db = new Client(
    resolveDbConfig(DIRECT_URL, {
      mode: DATABASE_SSL as "verify" | "disable" | undefined,
      ca: DATABASE_CA_CERT?.replaceAll("\\n", "\n"),
    })
  );
  await db.connect();
  // ALTER ROLE takes no bind parameters, so let Postgres do the quoting.
  const { rows } = await db.query<{ statement: string }>(
    "select format('alter role app_server with password %L', $1::text) as statement",
    [password]
  );
  await db.query(rows[0]?.statement ?? "");
  await db.end();
  console.log("Password set for role app_server.");
}

main().catch((error) => {
  console.error(error.message);
  process.exit(1);
});

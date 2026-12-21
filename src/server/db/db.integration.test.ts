import type { JwtPayload } from "@supabase/supabase-js";
import { Client } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

/**
 * Runs the real `withRls`, `rpc` wrappers and profiles repository against a
 * Supabase-shaped Postgres (the local stack from `supabase start`, with this
 * repo's migrations applied and the `app_server` role's password set).
 *
 *   TEST_DATABASE_URL        connection of the app role  (app_server)
 *   TEST_DATABASE_ADMIN_URL  connection that may write auth.users (postgres)
 *
 * Without them the suite is skipped, so `pnpm test` needs no database. It is
 * what proves the TypeScript still matches the SQL (function names, argument
 * order, result columns), which pgTAP alone cannot.
 */
const appUrl = process.env.TEST_DATABASE_URL;
const adminUrl = process.env.TEST_DATABASE_ADMIN_URL;

const ALICE = "a0000000-0000-4000-8000-0000000000a1";
const BOB = "b0000000-0000-4000-8000-0000000000b2";
const CAROL = "c0000000-0000-4000-8000-0000000000c3"; // admin
const S_ALICE_1 = "a1000000-0000-4000-8000-000000000001";
const S_ALICE_2 = "a1000000-0000-4000-8000-000000000002";
const S_ALICE_OLD = "a1000000-0000-4000-8000-000000000003";
const S_BOB = "b1000000-0000-4000-8000-000000000001";
const S_CAROL = "c1000000-0000-4000-8000-000000000001";

const claims = (sub: string, sessionId: string): JwtPayload =>
  ({
    sub,
    session_id: sessionId,
    role: "authenticated",
    aud: "authenticated",
  }) as JwtPayload;

describe.skipIf(!(appUrl && adminUrl))("database integration", () => {
  let admin: Client;
  // Loaded after DATABASE_URL is set, because the client reads it on first use.
  let db: typeof import("./client");
  let rpc: typeof import("./rpc").rpc;
  let profilesRepo: typeof import("./repositories/profiles").profilesRepo;

  const sessionCount = async (id: string) =>
    Number(
      (
        await admin.query("select count(*) from auth.sessions where id = $1", [
          id,
        ])
      ).rows[0].count
    );

  beforeAll(async () => {
    process.env.DATABASE_URL = appUrl;
    admin = new Client({ connectionString: adminUrl });
    await admin.connect();
    await admin.query(
      "delete from auth.users where email like '%@integration.test'"
    );
    await admin.query(
      `insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data) values
        ($1, 'alice@integration.test', now(), '{"name":"Alice"}'),
        ($2, 'bob@integration.test',   now(), '{"name":"Bob"}'),
        ($3, 'carol@integration.test', now(), '{"name":"Carol"}')`,
      [ALICE, BOB, CAROL]
    );
    await admin.query("update app.profiles set role = 'admin' where id = $1", [
      CAROL,
    ]);
    await admin.query(
      `insert into auth.sessions (id, user_id, created_at) values
        ($1, $2, now() - interval '1 hour'),
        ($3, $2, now() - interval '2 hours'),
        ($4, $2, now() - interval '8 days'),
        ($5, $6, now()),
        ($7, $8, now())`,
      [S_ALICE_1, ALICE, S_ALICE_2, S_ALICE_OLD, S_BOB, BOB, S_CAROL, CAROL]
    );
    db = await import("./client");
    ({ rpc } = await import("./rpc"));
    ({ profilesRepo } = await import("./repositories/profiles"));
  });

  afterAll(async () => {
    await admin?.query(
      "delete from auth.users where email like '%@integration.test'"
    );
    await admin?.end();
  });

  it("creates a profile (and a welcome notification) for a new auth user", async () => {
    const profile = await db.withRls(claims(ALICE, S_ALICE_1), (tx) =>
      profilesRepo.findById(tx, ALICE)
    );
    expect(profile).toMatchObject({
      id: ALICE,
      email: "alice@integration.test",
      name: "Alice",
      role: "user",
    });
    const notifications = await db.withRls(claims(ALICE, S_ALICE_1), (tx) =>
      tx.execute("select count(*)::int as n from app.notifications" as never)
    );
    expect(Number((notifications.rows[0] as { n: number }).n)).toBeGreaterThan(
      0
    );
  });

  it("RLS: a user sees only their own profile, an admin sees all", async () => {
    const asAlice = await db.withRls(claims(ALICE, S_ALICE_1), (tx) =>
      profilesRepo.findById(tx, BOB)
    );
    expect(asAlice).toBeUndefined();

    const aliceSearch = await db.withRls(claims(ALICE, S_ALICE_1), (tx) =>
      profilesRepo.search(tx, { q: "", limit: 10, offset: 0 })
    );
    expect(aliceSearch.rows.map((row) => row.id)).toEqual([ALICE]);
    expect(aliceSearch.total).toBe(1);

    const carolSearch = await db.withRls(claims(CAROL, S_CAROL), (tx) =>
      profilesRepo.search(tx, { q: "@integration.test", limit: 10, offset: 0 })
    );
    expect(carolSearch.total).toBe(3);
  });

  it("search takes LIKE wildcards literally", async () => {
    const result = await db.withRls(claims(CAROL, S_CAROL), (tx) =>
      profilesRepo.search(tx, { q: "%", limit: 10, offset: 0 })
    );
    expect(result.total).toBe(0);
  });

  it("hides the profile once the session is older than its lifetime", async () => {
    const profile = await db.withRls(claims(ALICE, S_ALICE_OLD), (tx) =>
      profilesRepo.findById(tx, ALICE)
    );
    expect(profile).toBeUndefined();
  });

  it("expireCurrentSession deletes only the caller's expired session", async () => {
    expect(await sessionCount(S_ALICE_OLD)).toBe(1);
    await db.withRls(claims(ALICE, S_ALICE_OLD), (tx) =>
      rpc.expireCurrentSession(tx)
    );
    expect(await sessionCount(S_ALICE_OLD)).toBe(0);
    // A live session is left alone.
    await db.withRls(claims(ALICE, S_ALICE_1), (tx) =>
      rpc.expireCurrentSession(tx)
    );
    expect(await sessionCount(S_ALICE_1)).toBe(1);
  });

  it("records the device and lists sessions in the shape the UI expects", async () => {
    await db.withRls(claims(ALICE, S_ALICE_1), (tx) =>
      rpc.recordSessionDevice(tx, "Vitest/1.0", "203.0.113.9")
    );
    const sessions = await db.withRls(claims(ALICE, S_ALICE_1), (tx) =>
      rpc.listMySessions(tx)
    );
    expect(sessions.map((s) => s.id).sort()).toEqual(
      [S_ALICE_1, S_ALICE_2].sort()
    );
    const current = sessions.find((s) => s.id === S_ALICE_1);
    expect(current).toMatchObject({
      userAgent: "Vitest/1.0",
      ip: "203.0.113.9",
    });
    expect(new Date(current?.createdAt ?? "").toISOString()).toBe(
      current?.createdAt
    );
  });

  it("revokeMySession removes your own session but not someone else's", async () => {
    await db.withRls(claims(BOB, S_BOB), (tx) =>
      rpc.revokeMySession(tx, S_ALICE_2)
    );
    expect(await sessionCount(S_ALICE_2)).toBe(1);
    await db.withRls(claims(ALICE, S_ALICE_1), (tx) =>
      rpc.revokeMySession(tx, S_ALICE_2)
    );
    expect(await sessionCount(S_ALICE_2)).toBe(0);
  });

  it("admin functions: only admins, never on yourself", async () => {
    await expect(
      db.withRls(claims(ALICE, S_ALICE_1), (tx) =>
        rpc.assertAdminTarget(tx, BOB)
      )
    ).rejects.toThrow();
    await expect(
      db.withRls(claims(CAROL, S_CAROL), (tx) =>
        rpc.assertAdminTarget(tx, CAROL)
      )
    ).rejects.toThrow();
    await expect(
      db.withRls(claims(CAROL, S_CAROL), (tx) => rpc.assertAdminTarget(tx, BOB))
    ).resolves.toBeDefined();

    await db.withRls(claims(CAROL, S_CAROL), (tx) =>
      rpc.adminSetRole(tx, BOB, "admin")
    );
    expect(
      (await admin.query("select role from app.profiles where id = $1", [BOB]))
        .rows[0].role
    ).toBe("admin");
    await db.withRls(claims(CAROL, S_CAROL), (tx) =>
      rpc.adminSetRole(tx, BOB, "user")
    );

    await db.withRls(claims(CAROL, S_CAROL), (tx) =>
      rpc.adminSetBanReason(tx, BOB, "spam")
    );
    expect(
      (
        await admin.query("select ban_reason from app.profiles where id = $1", [
          BOB,
        ])
      ).rows[0].ban_reason
    ).toBe("spam");
    await db.withRls(claims(CAROL, S_CAROL), (tx) =>
      rpc.adminSetBanReason(tx, BOB, null)
    );
  });

  it("avatar path: lock + set works for your own folder, the constraint stops others", async () => {
    const path = `${ALICE}/photo.png`;
    const previous = await db.withRls(claims(ALICE, S_ALICE_1), async (tx) => {
      const old = await profilesRepo.lockAvatarPath(tx, ALICE);
      await profilesRepo.setAvatarPath(tx, ALICE, path);
      return old;
    });
    expect(previous).toBeNull();
    expect(
      await db.withRls(claims(ALICE, S_ALICE_1), (tx) =>
        profilesRepo.lockAvatarPath(tx, ALICE)
      )
    ).toBe(path);
    await expect(
      db.withRls(claims(ALICE, S_ALICE_1), (tx) =>
        profilesRepo.setAvatarPath(tx, ALICE, `${BOB}/steal.png`)
      )
    ).rejects.toThrow();
  });

  it("updateName only changes your own profile", async () => {
    await db.withRls(claims(ALICE, S_ALICE_1), (tx) =>
      profilesRepo.updateName(tx, ALICE, "Alice B")
    );
    await db.withRls(claims(ALICE, S_ALICE_1), (tx) =>
      profilesRepo.updateName(tx, BOB, "Hacked")
    );
    const names = (
      await admin.query(
        "select id, name from app.profiles where id in ($1,$2)",
        [ALICE, BOB]
      )
    ).rows;
    expect(names.find((r) => r.id === ALICE)?.name).toBe("Alice B");
    expect(names.find((r) => r.id === BOB)?.name).toBe("Bob");
  });

  it("createNotification (server-only) reaches the user, and a user cannot call it", async () => {
    await db.asServer((client) =>
      rpc.createNotification(client, ALICE, {
        title: "Hello",
        body: "From a test",
        actionsJson: null,
      })
    );
    const { rows } = await admin.query(
      "select title from app.notifications where user_id = $1 and title = 'Hello'",
      [ALICE]
    );
    expect(rows).toHaveLength(1);
    await expect(
      db.withRls(claims(ALICE, S_ALICE_1), (tx) =>
        rpc.createNotification(tx, ALICE, {
          title: "x",
          body: "y",
          actionsJson: null,
        })
      )
    ).rejects.toThrow();
  });
});

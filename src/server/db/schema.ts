// biome-ignore lint/performance/noBarrelFile: drizzle-kit and the db client need one module that aggregates every feature's tables.
export * from "~/features/auth/server/db-schema";
export * from "~/features/notification/server/db-schema";

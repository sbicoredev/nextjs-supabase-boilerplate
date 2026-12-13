#!/usr/bin/env bash
set -euo pipefail

# `next start` does not work with `output: "standalone"` (next.config.ts) —
# it prints a warning and serves nothing. The standalone build needs
# public/ and .next/static copied alongside server.js, the same assembly
# the Dockerfile does in its runner stage. This script does that assembly
# for local/CI use so `pnpm start` behaves the way `next start` normally
# would, without duplicating the standalone output on every `next build`.
#
# Safe to run repeatedly: the targets are removed first, otherwise a second
# `cp -r public .next/standalone/public` nests the copy as public/public.
rm -rf .next/standalone/public .next/standalone/.next/static
mkdir -p .next/standalone/.next
cp -r public .next/standalone/public
cp -r .next/static .next/standalone/.next/static

# `next build` copies `.env`, secrets included, into the standalone folder, and
# server.js loads that copy at run time: it expands `$` in values and keeps
# variables you have since removed. Delete it so the root `.env` below is the
# only source.
rm -f .next/standalone/.env

# The standalone server does not read the project's root `.env`, so a local
# `.env` is passed to Node, which parses it as data. It is NOT sourced as shell
# (that would run `$(...)` and expand `$` in values). Like Next.js and dotenv,
# a variable that is already set in the environment wins over the file.
exec node --env-file-if-exists=.env .next/standalone/server.js

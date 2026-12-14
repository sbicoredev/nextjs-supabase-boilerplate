# Keep NODE_VERSION in sync with "engines.node" in package.json and
# NODE_VERSION in .github/workflows/ci.yaml. Same for PNPM_VERSION below and
# the one in ci.yaml. Bump them now and then to pick up security patches.
# We use the -trixie-slim variant (Debian 13, no build tools) so there is less
# for the Trivy scan to flag.
ARG NODE_VERSION=26.15.0-trixie-slim

# ============================================
# base: Node image shared by every stage
# ============================================
FROM node:${NODE_VERSION} AS base

RUN apt-get update \
    && apt-get upgrade -y --no-install-recommends \
    && rm -rf /var/lib/apt/lists/*

# ============================================
# pnpm: Node 25+ no longer ships Corepack, and package.json has no
# "packageManager" field anyway, so we install a pinned pnpm from npm.
# ============================================
FROM base AS pnpm

ARG PNPM_VERSION=12.29.0
RUN npm install -g pnpm@${PNPM_VERSION}

# ============================================
# deps: install node_modules.
# Kept as its own stage so it only re-runs when the lockfile or manifest change.
# ============================================
FROM pnpm AS deps

WORKDIR /app

# There's no git repo in the image, so skip husky's `prepare` hook.
ENV HUSKY=0

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./

RUN --mount=type=cache,id=pnpm-store,target=/root/.local/share/pnpm/store \
    pnpm install --frozen-lockfile

# ============================================
# builder: build the Next.js app (standalone output)
# ============================================
FROM pnpm AS builder

WORKDIR /app

COPY --from=deps /app/node_modules ./node_modules
COPY . .

# NEXT_PUBLIC_* values get baked into the client bundle at build time, so they
# can't be changed with `docker run`. Pass them as build args instead
# (see docker-compose.yaml and `pnpm docker:build`).
ARG NEXT_PUBLIC_APP_URL=http://localhost:3000
ARG NEXT_PUBLIC_APP_NAME=Acme
ENV NEXT_PUBLIC_APP_URL=$NEXT_PUBLIC_APP_URL
ENV NEXT_PUBLIC_APP_NAME=$NEXT_PUBLIC_APP_NAME

ENV NODE_ENV=production
# Skip env validation (t3-env) during the build. The real values are only
# needed at runtime, so one image can be built once and used in every
# environment. CI does the same.
ENV SKIP_ENV_VALIDATION=1
# Turn off Next.js anonymous telemetry during the build. Remove this line if
# you'd rather leave it on: https://nextjs.org/telemetry
ENV NEXT_TELEMETRY_DISABLED=1

RUN pnpm build

# ============================================
# migrator-deps: same node_modules as `deps`, minus two Go binaries.
# esbuild (a drizzle-kit dependency) and the native `tsc` are written in Go, so
# Trivy flags them for Go standard library CVEs we can't patch ourselves.
# `drizzle-kit migrate` doesn't use either one, so we delete them here.
# esbuild's binary is hard-linked in two places, hence the three paths.
# ============================================
FROM deps AS migrator-deps

RUN find node_modules/.pnpm -type f -size +1M \
      \( -path '*/node_modules/esbuild/bin/esbuild' \
      -o -path '*/node_modules/@esbuild/*/bin/esbuild' \
      -o -path '*/node_modules/@typescript/*/lib/tsc' \) \
      -print -delete

# ============================================
# migrator: runs the Drizzle SQL migrations, then exits.
# The runtime image doesn't include drizzle-kit, so run this one as a
# separate job before (or alongside) each deploy:
#   docker build --target migrator -t nextjs-boilerplate-migrate .
#   docker run --rm --env-file .env nextjs-boilerplate-migrate
# ============================================
FROM pnpm AS migrator

# Nothing here needs npm or npx at runtime, so remove them.
RUN rm -rf \
    /usr/local/lib/node_modules/npm \
    /usr/local/bin/npm \
    /usr/local/bin/npx

WORKDIR /app

COPY --from=migrator-deps /app/node_modules ./node_modules
COPY package.json drizzle.config.ts ./
COPY migrations ./migrations

CMD ["pnpm", "exec", "drizzle-kit", "migrate"]

# ============================================
# runner: the image that serves the app
# ============================================
FROM base AS runner

# Nothing here needs npm or npx at runtime, so remove them.
RUN rm -rf \
    /usr/local/lib/node_modules/npm \
    /usr/local/bin/npm \
    /usr/local/bin/npx

WORKDIR /app

ENV NODE_ENV=production
ENV PORT=3000
ENV HOSTNAME="0.0.0.0"
# Turn off Next.js anonymous telemetry at runtime. Remove this line if you'd
# rather leave it on: https://nextjs.org/telemetry
ENV NEXT_TELEMETRY_DISABLED=1

# Run as a non-root user. The Node image only has a `node` user, so we create
# the `nodejs` user used by --chown and USER below.
RUN groupadd --system --gid 1001 nodejs \
    && useradd --system --uid 1001 --gid nodejs --no-create-home nodejs

# Next.js needs to write its prerender cache here.
RUN mkdir .next && chown nodejs:nodejs .next

COPY --from=builder --chown=nodejs:nodejs /app/public ./public
# The standalone output only contains the files the app actually uses, which
# keeps the image small: https://nextjs.org/docs/advanced-features/output-file-tracing
COPY --from=builder --chown=nodejs:nodejs /app/.next/standalone ./
COPY --from=builder --chown=nodejs:nodejs /app/.next/static ./.next/static
# To keep the fetch cache from the build so cached responses are there on
# startup, uncomment this line:
# COPY --from=builder --chown=nodejs:nodejs /app/.next/cache ./.next/cache

USER nodejs

EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
    CMD node -e "fetch('http://127.0.0.1:'+process.env.PORT+'/api/health').then(r=>{if(r.status!==200)process.exit(1)}).catch(()=>process.exit(1))"

# server.js is generated by the Next.js standalone build.
CMD ["node", "server.js"]

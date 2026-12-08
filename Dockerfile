# ──────────────────────────────────────────────
# Stage 1: Install dependencies
# ──────────────────────────────────────────────
FROM node:24.22.0-alpine AS deps
RUN apk add --no-cache libc6-compat openssl
WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci --ignore-scripts

# ──────────────────────────────────────────────
# Stage 2: Build the application
# ──────────────────────────────────────────────
FROM node:24.22.0-alpine AS builder
RUN apk add --no-cache libc6-compat openssl
WORKDIR /app

COPY --from=deps /app/node_modules ./node_modules
COPY . .

# Generate Prisma client. Prisma 7 loads prisma.config.ts at generate time and
# fails without DATABASE_URL (scripts/db/postgres-url-policy.mjs requires a
# user AND password in the URL authority). The password is generated fresh for
# every build, lives only inside this RUN layer, and never reaches the runtime
# image (Compose injects the real URL; the final stage copies no .env). No
# credential literal exists in this file — Sonar secrets:S6698 clean by
# construction (a fixed dummy would be a hardcoded secret).
# NOTE: DATABASE_URL must precede `prisma generate`.
# checkov:skip=CKV_SECRET_4:Build-only ephemeral DATABASE_URL for `prisma generate`; never used at runtime (Compose injects the real URL, final stage does not inherit this layer's env).
RUN BUILD_PASS="$(tr -dc 'A-Za-z0-9' </dev/urandom | head -c 24)" \
    && export DATABASE_URL="postgresql://build:${BUILD_PASS}@localhost:5432/changemappers" \
    && printf 'DATABASE_URL=%s\n' "$DATABASE_URL" > .env \
    && rm -rf /app/src/generated/prisma && mkdir -p /app/src/generated/prisma \
    && npx prisma generate

ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
ENV SKIP_ENV_CHECK=1
# Raise the V8 old-space ceiling for the production build. The Next.js build worker
# otherwise hits Node's default ~2GB heap limit and SIGABRTs ("Ineffective mark-compacts
# near heap limit") — this killed a real VPS deploy once the TOTP/qrcode deps grew the
# build (the 4GB VPS has 8GB swap, so the headroom is available; CI builds at 6144).
ENV NODE_OPTIONS="--max-old-space-size=4096"
# Build-time env validation only needs a syntactically valid URL. Runtime
# Compose injects the real database URL into the final container. The .env
# written during `prisma generate` above (ephemeral build-only password) is
# sourced here so every build tool sees exactly what the old ENV provided
# (check-env.js, `db:generate` → prisma generate → prisma.config.ts); Next.js
# would also load .env itself, but explicit sourcing leaves no dotenv gap.
RUN set -a && . ./.env && set +a && node scripts/dev/generate-routes-json.mjs
RUN set -a && . ./.env && set +a && npm run build && rm -f .env

# ──────────────────────────────────────────────
# Stage 3: Install production-only dependencies
# ──────────────────────────────────────────────
FROM node:24.22.0-alpine AS prod-deps
WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci --omit=dev --ignore-scripts

# ──────────────────────────────────────────────
# Stage 4: Production runtime
# ──────────────────────────────────────────────
FROM node:24.22.0-alpine AS runner
RUN apk -U upgrade && apk add --no-cache openssl && rm -rf /var/cache/apk/* \
    && rm -rf /usr/local/lib/node_modules/npm /usr/local/bin/npm /usr/local/bin/npx
WORKDIR /app

ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1

RUN addgroup --system --gid 1001 nodejs && \
    adduser --system --uid 1001 nextjs

# Copy standalone output
COPY --from=builder /app/.next/standalone ./
COPY --from=builder /app/.next/static ./.next/static
COPY --from=builder /app/public ./public
COPY --from=builder /app/package.json ./package.json
COPY --from=builder /app/package-lock.json ./package-lock.json
COPY --from=builder /app/prisma.config.ts ./prisma.config.ts
COPY --from=builder /app/routes.json ./routes.json
COPY --from=prod-deps /app/node_modules ./node_modules

# Copy Prisma schema and migrations (for runtime migrations if needed)
COPY --from=builder /app/prisma ./prisma
COPY --from=builder /app/src/generated ./src/generated
COPY --from=builder /app/src/lib/legal-versions.ts ./src/lib/legal-versions.ts
COPY --from=builder /app/src/lib/taxonomy ./src/lib/taxonomy

COPY --from=builder /app/scripts/ops/verify-db-roles.mjs ./scripts/ops/verify-db-roles.mjs
COPY --from=builder /app/scripts/db/migration-preflight.mjs ./scripts/db/migration-preflight.mjs
COPY --from=builder /app/scripts/db/baseline.mjs ./scripts/db/baseline.mjs
COPY --from=builder /app/scripts/db/bootstrap.mjs ./scripts/db/bootstrap.mjs
COPY --from=builder /app/scripts/db/postgres-url-policy.mjs ./scripts/db/postgres-url-policy.mjs
# Imported by prisma.config.ts: without it every Prisma CLI call in this image fails.
COPY --from=builder /app/scripts/db/prisma-cli-mode.mjs ./scripts/db/prisma-cli-mode.mjs
COPY --from=builder /app/scripts/db/bootstrap-manifest.json ./scripts/db/bootstrap-manifest.json
COPY --from=builder /app/prisma/legacy-migrations/manifest.json ./prisma/legacy-migrations/manifest.json
RUN mkdir -p /app/.next/cache && chown -R nextjs:nodejs /app/.next/cache

# Build identity for the admin provenance footer (src/app/actions/admin/build-info.ts); the
# runtime image has no .git, so deploy-vps.sh passes these as --build-arg.
ARG SOURCE_COMMIT=""
ARG BUILD_TIME=""
ENV SOURCE_COMMIT=${SOURCE_COMMIT}
ENV BUILD_TIME=${BUILD_TIME}

USER nextjs

EXPOSE 3000

ENV PORT=3000
ENV HOSTNAME="0.0.0.0"

CMD ["node", "server.js"]

HEALTHCHECK --interval=30s --timeout=5s --start-period=30s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:3000/api/health').then((response) => process.exit(response.ok ? 0 : 1)).catch(() => process.exit(1))"

# Base-image policy (Wave 7 ops batch 2, orchestrator decision PIN-EXACT): all stages pin
# node:24.22.0-alpine to match .nvmrc (24.22.0) for reproducible builds. Tracking the floating
# node:24-alpine line was rejected: it silently advances the runtime under a locked lockfile
# (observed drift to 24.18.0). Bumping the pin is a deliberate toolchain change, not a side
# effect of rebuilding.

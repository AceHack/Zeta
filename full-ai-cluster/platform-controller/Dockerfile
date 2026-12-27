# Zeta platform controller — the generic Deployable→Kubernetes reconciler.
# Bun runtime; no build step (TS runs directly). Distroless-style: non-root.
FROM oven/bun:1.5.0-alpine@sha256:7e147893b5d516a55e86dddb9e2613c9ff255533f43d88ae870f5fc86e897645

WORKDIR /app

# Dependencies first for layer caching (only @types/bun + typescript, dev-only —
# the runtime has zero production deps, it talks raw HTTPS to the API server).
COPY package.json bun.lock* ./
RUN bun install --frozen-lockfile --production || bun install --production

COPY src ./src

# Run as an unprivileged user; the bun base image ships the `bun` user (uid 1000).
USER bun

ENTRYPOINT ["bun", "run", "src/controller.ts"]

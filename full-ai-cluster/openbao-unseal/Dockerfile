# zeta-bao-unseal — Shamir unseal sidecar for kind/CI OpenBao.
#
# Build context is the repository root (see build-platform-images.yml
# matrix entry `zeta-bao-unseal`). Runtime is a bun bundle of
# src/Core.TypeScript/cluster/openbao-unseal-sidecar.ts. Do not commit
# the compiled JS.
#
# Missing share cache must WAIT, not crash-loop: directoryShareFetcher
# returns [] when the mount is absent, and validateShares refuses a
# short set without throwing. A sidecar CrashLoopBackOff is
# indistinguishable from a broken store.
#
# extraContainers in openbao/Application.yaml pin this image by digest
# once GHCR answers 200 anonymously (081M23HCFYK087G0R003M8HJDF).

FROM oven/bun:1.5.0-alpine@sha256:7e147893b5d516a55e86dddb9e2613c9ff255533f43d88ae870f5fc86e897645 AS build
WORKDIR /src
COPY src/Core.TypeScript/cluster/openbao-unseal-sidecar.ts \
     src/Core.TypeScript/cluster/vault-unsealer.ts \
     src/Core.TypeScript/cluster/ephemeral-vault-init.ts \
     ./
RUN bun build ./openbao-unseal-sidecar.ts --target bun --outfile /out/openbao-unseal-sidecar.js

FROM oven/bun:1.5.0-alpine@sha256:7e147893b5d516a55e86dddb9e2613c9ff255533f43d88ae870f5fc86e897645
WORKDIR /app
COPY --from=build /out/openbao-unseal-sidecar.js .
USER bun
ENTRYPOINT ["bun", "/app/openbao-unseal-sidecar.js"]

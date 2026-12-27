FROM node:24-bookworm-slim AS base
WORKDIR /nexus
RUN npm install -g pnpm@10.25.0
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/api/package.json apps/api/
COPY packages/schemas/package.json packages/schemas/

FROM base AS api
RUN pnpm --filter @nexus/api --filter @nexus/schemas install --prod --frozen-lockfile
COPY apps/api apps/api
COPY packages/schemas packages/schemas
ENV HOST=0.0.0.0 NODE_ENV=production
USER node
WORKDIR /nexus/apps/api
CMD ["node","--import","tsx","server.ts"]

FROM base AS build
COPY apps/web apps/web
COPY packages packages
COPY tsconfig.json ./
RUN pnpm install --frozen-lockfile && pnpm --filter @nexus/web build

FROM caddy:2-alpine AS web
COPY infrastructure/Caddyfile /etc/caddy/Caddyfile
COPY --from=build /nexus/apps/web/dist /srv

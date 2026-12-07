# syntax=docker/dockerfile:1
FROM node:24-bookworm-slim AS base
WORKDIR /app

RUN apt-get update \
    && apt-get install -y --no-install-recommends ca-certificates openssl \
    && rm -rf /var/lib/apt/lists/*

FROM base AS tooling
RUN npm install --global pnpm@12.16.1
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./

FROM tooling AS build
RUN pnpm install --frozen-lockfile
COPY prisma7.config.ts tsconfig.json ./
COPY prisma ./prisma
COPY src ./src
RUN pnpm exec prisma generate --config prisma7.config.ts \
    && pnpm build

FROM build AS migrations
ENV NODE_ENV=production
USER node
CMD ["./node_modules/.bin/prisma", "migrate", "deploy", "--config", "prisma7.config.ts"]

FROM tooling AS production-dependencies
RUN pnpm install --prod --frozen-lockfile

FROM base AS runtime
ENV NODE_ENV=production HOST=0.0.0.0 PORT=4000
COPY package.json ./
COPY --from=production-dependencies /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist

USER node
RUN node -e "require('argon2')"
EXPOSE 4000
HEALTHCHECK --interval=30s --timeout=5s --start-period=15s \
    CMD ["node", "-e", "fetch('http://127.0.0.1:' + process.env.PORT + '/?query=%7B_health%7D', { headers: { 'apollo-require-preflight': 'true' } }).then(response => response.json()).then(result => { process.exitCode = result.data?._health === true ? 0 : 1 }).catch(() => { process.exitCode = 1 })"]

CMD ["node", "dist/server.js"]

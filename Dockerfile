# syntax=docker/dockerfile:1
FROM node:24.21.0-bookworm-slim AS base
WORKDIR /app

FROM base AS dependencies
COPY package.json package-lock.json ./
RUN npm ci --no-audit

FROM dependencies AS migration
COPY drizzle ./drizzle
COPY scripts/migrate.ts ./scripts/migrate.ts
COPY src/server/db/migrate.ts ./src/server/db/migrate.ts
USER node
CMD ["npm", "run", "db:migrate"]

FROM dependencies AS source
ENV NEXT_TELEMETRY_DISABLED=1
COPY next.config.ts tsconfig.json ./
COPY scripts/monaco-sanitizer.cjs ./scripts/monaco-sanitizer.cjs
COPY src ./src

FROM source AS preview
RUN chown node:node /app
USER node
CMD ["npm", "run", "dev", "--", "--hostname", "0.0.0.0"]

FROM source AS build
RUN npm run build

FROM base AS runtime
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 HOSTNAME=0.0.0.0 PORT=3000
COPY --from=build --chown=node:node /app/.next/standalone ./
COPY --from=build --chown=node:node /app/.next/static ./.next/static
USER node
EXPOSE 3000
CMD ["node", "server.js"]

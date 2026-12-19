FROM node:24-bookworm-slim AS base
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates openssl \
    && rm -rf /var/lib/apt/lists/*

FROM base AS build
COPY package.json package-lock.json ./
COPY frontend/package.json ./frontend/
COPY backend/package.json ./backend/
COPY prisma/schema.prisma ./prisma/
RUN npm ci --workspace=@serviceapp/api --include-workspace-root --include=dev --no-audit --no-fund \
    && npm run db:generate
COPY backend/tsconfig.json ./backend/
COPY backend/src/ ./backend/src/
RUN npm run build -w @serviceapp/api \
    && npm prune --workspace=@serviceapp/api --include-workspace-root --omit=dev --ignore-scripts --no-audit --no-fund \
    && node -e "require('@prisma/client'); require('argon2'); require('sharp')"

FROM base AS api
RUN apt-get update && apt-get install -y --no-install-recommends chromium fonts-liberation fonts-noto-core \
    && rm -rf /var/lib/apt/lists/*
ENV NODE_ENV=production CHROMIUM_EXECUTABLE_PATH=/usr/bin/chromium
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/backend ./backend
USER node
CMD ["node", "backend/dist/main.js"]

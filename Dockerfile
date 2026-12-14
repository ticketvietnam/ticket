# syntax=docker/dockerfile:1
# Hai image từ một Dockerfile:
#   app   - Next.js standalone (web khách, quản trị, API)
#   tools - đủ node_modules để chạy worker pg-boss và prisma migrate deploy

FROM node:22-alpine AS base
RUN corepack enable
WORKDIR /app

FROM base AS deps
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml prisma.config.ts ./
COPY prisma ./prisma
RUN pnpm install --frozen-lockfile

FROM deps AS build
# Địa chỉ công khai dùng cho thẻ chia sẻ (og:image, canonical). Đổi khi chuyển sang ticketvietnam.vn.
ARG SITE_URL=https://ticket.vivagotravel.com
ENV SITE_URL=$SITE_URL
COPY . .
RUN pnpm build

FROM node:22-alpine AS app
WORKDIR /app
ENV NODE_ENV=production PORT=3000 HOSTNAME=0.0.0.0
RUN addgroup -S app && adduser -S app -G app
COPY --from=build --chown=app:app /app/.next/standalone ./
COPY --from=build --chown=app:app /app/.next/static ./.next/static
COPY --from=build --chown=app:app /app/public ./public
USER app
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s \
  CMD node -e "fetch('http://127.0.0.1:3000/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "server.js"]

FROM deps AS tools
COPY . .
ENV NODE_ENV=production
USER node
CMD ["node_modules/.bin/tsx", "src/worker/index.ts"]

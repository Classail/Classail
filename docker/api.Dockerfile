# Image chạy thật của API (staging, sau này pilot). Không dùng cho phát triển (xem dev.Dockerfile).
# Build từ gốc repo: docker build -f docker/api.Dockerfile -t classail-api .
# Biến môi trường (DATABASE_URL, SUPABASE_*, WEB_ORIGIN…) truyền lúc chạy, không đưa vào image.
# Migration không chạy trong container: workflow deploy-staging chạy `prisma migrate deploy` trước khi deploy.

ARG NODE_VERSION=24
ARG PNPM_VERSION=10.34.9

# ---------- Build: cài đủ gói, build API và đóng gói phụ thuộc production (target prune của Nx) ----------
FROM node:${NODE_VERSION}-bookworm-slim AS build
ARG PNPM_VERSION
RUN corepack enable && corepack prepare pnpm@${PNPM_VERSION} --activate
ENV NX_DAEMON=false NX_NO_CLOUD=true CI=true
WORKDIR /repo
COPY . .
RUN pnpm install --frozen-lockfile
# prune = build (webpack, gồm prisma generate) + dist/package.json + lockfile rút gọn + @classail/contracts.
RUN pnpm nx run api:prune --skip-nx-cache

# ---------- Runtime: chỉ dist và phụ thuộc production ----------
FROM node:${NODE_VERSION}-bookworm-slim AS runtime
ARG PNPM_VERSION
RUN corepack enable && corepack prepare pnpm@${PNPM_VERSION} --activate
ENV NODE_ENV=production PORT=3333
WORKDIR /app
COPY --from=build /repo/apps/api/dist/ ./
RUN pnpm install --prod --frozen-lockfile && rm -rf /root/.cache /root/.local/share/pnpm/store
# Commit của image (workflow deploy-staging truyền --build-arg GIT_COMMIT=<sha>): GET /api/v1/health trả giá trị này
# để workflow deploy biết Render đã chạy đúng bản (F82). Khai báo sau bước cài gói: ARG đổi giá trị làm mất cache
# của mọi lệnh RUN phía sau nó.
ARG GIT_COMMIT=
ENV GIT_COMMIT=${GIT_COMMIT}
USER node
EXPOSE 3333
# Render và các nền tảng khác kiểm tra sống qua GET /api/v1/health.
CMD ["node", "main.js"]

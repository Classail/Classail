# Môi trường phát triển chung cho cả nhóm: Node, pnpm và Nx giống nhau trên mọi máy.
# Mã nguồn không chép vào image mà gắn từ máy (bind mount) trong docker-compose.yml,
# còn node_modules nằm trong volume riêng để không lẫn bản build native của macOS/Windows.
FROM node:24-bookworm-slim

# git cho `nx affected`, ca-certificates cho pnpm tải gói qua HTTPS.
RUN apt-get update \
  && apt-get install -y --no-install-recommends git ca-certificates \
  && rm -rf /var/lib/apt/lists/*

# Đúng phiên bản pnpm trong package.json (packageManager).
ARG PNPM_VERSION=10.34.9
RUN corepack enable && corepack prepare pnpm@${PNPM_VERSION} --activate

ENV PNPM_HOME=/home/node/.local/share/pnpm \
  PATH=/home/node/.local/share/pnpm:$PATH \
  # Nx daemon không cần trong container và hay kẹt khi nhiều container dùng chung thư mục.
  NX_DAEMON=false \
  NEXT_TELEMETRY_DISABLED=1

# Tạo sẵn các điểm gắn volume với quyền của user node, để volume mới tạo không thuộc root.
RUN mkdir -p \
    /workspace/node_modules \
    /workspace/apps/web/node_modules \
    /workspace/apps/web/.next \
    /workspace/apps/api/node_modules \
    /workspace/.nx \
    /home/node/.local/share/pnpm \
  && chown -R node:node /workspace /home/node

USER node
WORKDIR /workspace

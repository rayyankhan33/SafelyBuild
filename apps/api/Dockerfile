# API (Express). Build from the repository root, because the API reads db/migrations and the
# demo-frame samples from outside apps/api:
#   docker build -f apps/api/Dockerfile -t safelybuild-api .
FROM node:22-slim

ENV NODE_ENV=production
WORKDIR /repo

# Install only the API workspace's production dependencies (no web app, no embedded PostgreSQL)
COPY package.json package-lock.json ./
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
RUN npm ci --omit=dev --workspace apps/api --include-workspace-root=false && npm cache clean --force

COPY apps/api apps/api
COPY db db

# Frames and uploads live in /data (a named volume in docker-compose.yml)
ENV STORAGE_DIR=/data PORT=4000
RUN mkdir -p /data && chown node:node /data
USER node

WORKDIR /repo/apps/api
EXPOSE 4000
HEALTHCHECK --interval=10s --timeout=5s --start-period=20s --retries=6 \
  CMD node -e "fetch('http://127.0.0.1:4000/api/health').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"
CMD ["node", "src/server.js"]

# syntax=docker/dockerfile:1
FROM node:22-alpine AS build
WORKDIR /app
# better-sqlite3 downloads a prebuilt binary; the compiler is there in case none fits.
RUN apk add --no-cache python3 make g++
COPY package.json package-lock.json ./
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
COPY packages/domain/package.json packages/domain/
RUN npm ci
COPY . .
ARG VITE_BUILD_NUMBER
RUN npm run build -w apps/web && npm prune --omit=dev

FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production
ENV APP_ENV=production
ENV DATABASE_PATH=/data/my2do.db
ENV WEB_DIST=/app/apps/web/dist
ENV PORT=3000
RUN apk add --no-cache su-exec
COPY --from=build /app /app
RUN chmod +x /app/docker-entrypoint.sh
RUN mkdir -p /data && chown node:node /data
VOLUME /data
EXPOSE 3000
HEALTHCHECK --interval=10s --timeout=3s --retries=12 CMD wget -qO- http://127.0.0.1:3000/api/health || exit 1
ENTRYPOINT ["/app/docker-entrypoint.sh"]
CMD ["npm", "run", "start", "-w", "apps/api"]

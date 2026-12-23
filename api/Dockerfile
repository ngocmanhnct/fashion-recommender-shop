# Image cho backend Express. 2 giai đoạn: (1) biên dịch TypeScript, (2) chỉ giữ dist/, seed/ và
# thư viện lúc chạy (không có TypeScript, công cụ test).

# ---- Giai đoạn 1: build ----
FROM node:24-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY tsconfig.json tsconfig.build.json ./
COPY src/ src/
RUN npm run build && npm prune --omit=dev

# ---- Giai đoạn 2: chạy ----
FROM node:24-slim
ENV NODE_ENV=production
WORKDIR /app
COPY --from=build /app/node_modules/ node_modules/
COPY --from=build /app/dist/ dist/
COPY package.json ./
COPY seed/ seed/
USER node
EXPOSE 8080
CMD ["node", "dist/server.js"]

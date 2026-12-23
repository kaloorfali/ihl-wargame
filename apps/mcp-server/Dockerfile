FROM node:22-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json ./
COPY scripts ./scripts
RUN npm ci

FROM node:22-alpine AS builder
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN npm run mcp:build

FROM node:22-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production

RUN addgroup --system --gid 1001 nodejs
RUN adduser --system --uid 1001 mcp

COPY --from=deps /app/node_modules ./node_modules
COPY --from=builder /app/apps/mcp-server/dist ./apps/mcp-server/dist
COPY package.json ./

USER mcp
EXPOSE 7001
ENV PORT=7001

CMD ["node", "apps/mcp-server/dist/index.js"]

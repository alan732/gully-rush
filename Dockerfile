FROM node:22-alpine AS builder
WORKDIR /app

COPY package.json package-lock.json tsconfig.base.json ./
COPY shared/package.json ./shared/
COPY server/package.json ./server/
COPY client/package.json ./client/

RUN npm ci --workspace=@gully-rush/shared --workspace=@gully-rush/server

COPY shared ./shared
COPY server ./server

RUN npm --workspace=@gully-rush/shared run build && npm --workspace=@gully-rush/server run build

FROM node:22-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production
ENV HOST=0.0.0.0
ENV PORT=2567

COPY --from=builder /app/package.json /app/package-lock.json ./
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/shared ./shared
COPY --from=builder /app/server ./server

EXPOSE 2567
CMD ["node", "server/dist/index.js"]

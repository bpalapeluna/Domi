FROM node:22.23.2-bookworm-slim AS deps
WORKDIR /app
COPY package.json pnpm-lock.yaml ./
RUN corepack enable && pnpm install --prod --frozen-lockfile --ignore-scripts

FROM node:22.23.2-bookworm-slim
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY index.html soporte.html *.js *.css *.png ./
COPY guide/ ./guide/
COPY fonts/ ./fonts/
COPY firmware/ ./firmware/
COPY server/ ./server/
ENV HOST=0.0.0.0 PORT=8080 NODE_ENV=production
USER node
EXPOSE 8080
CMD ["node", "server/server.cjs"]

# =============================================================================
# Node 24 LTS + pnpm 12 (CLI nativo). La versión de pnpm sale de "packageManager".
# =============================================================================
ARG NODE_IMAGE=node:24-alpine
ARG PNPM_VERSION=12.29.0

# =============================================================================
# STAGE 1: Dependencias y build
# =============================================================================
FROM ${NODE_IMAGE} AS builder
ARG PNPM_VERSION
WORKDIR /app
RUN npm install -g pnpm@${PNPM_VERSION} && pnpm --version
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile
COPY . .
# Al compilar solo se usan las variables públicas (PUBLIC_*). Los secretos llegan en tiempo
# de ejecución por env_file, así no quedan incrustados en el JavaScript de la imagen.
RUN if [ -f .env.production ]; then grep -E '^PUBLIC_' .env.production > .env.public || true; mv .env.public .env.production; fi \
    && pnpm build
# Solo dependencias de producción para la imagen final
RUN pnpm prune --prod

# =============================================================================
# STAGE 2: Producción
# =============================================================================
FROM ${NODE_IMAGE} AS production
WORKDIR /app

ENV NODE_ENV=production HOST=0.0.0.0 PORT=4321

RUN addgroup --system --gid 1001 nodejs && \
    adduser --system --uid 1001 astro

COPY --from=builder --chown=astro:nodejs /app/dist ./dist
COPY --from=builder --chown=astro:nodejs /app/node_modules ./node_modules
COPY --from=builder --chown=astro:nodejs /app/package.json ./

USER astro
EXPOSE 4321

# 127.0.0.1 y no localhost: en Alpine localhost resuelve a ::1 y Node escucha solo en IPv4.
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
    CMD wget --no-verbose --tries=1 --spider http://127.0.0.1:4321/ || exit 1

CMD ["node", "./dist/server/entry.mjs"]

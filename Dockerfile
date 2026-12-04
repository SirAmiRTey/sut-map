FROM node:22-bookworm-slim AS base
RUN npm install -g pnpm@12.6.0

FROM base AS deps
WORKDIR /app
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile

FROM base AS builder
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .
ENV NEXT_TELEMETRY_DISABLED=1
RUN pnpm build
RUN node -e "const path=require('path');const tsxDir=path.dirname(require.resolve('tsx'));const esbuild=require(require.resolve('esbuild',{paths:[tsxDir,process.cwd()]}));Promise.all([['src/db/migrate.ts','dist-cli/migrate.cjs'],['src/db/seed.ts','dist-cli/seed.cjs'],['src/scripts/create-admin.ts','dist-cli/create-admin.cjs']].map(([entry,out])=>esbuild.build({entryPoints:[entry],outfile:out,bundle:true,platform:'node',format:'cjs',target:'node22',external:['@node-rs/argon2']}))).catch(e=>{console.error(e);process.exit(1);});"

FROM node:22-bookworm-slim AS runner
WORKDIR /app
ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
ENV PORT=3000
ENV HOSTNAME="0.0.0.0"

RUN groupadd --system --gid 1001 nodejs \
  && useradd --system --uid 1001 --gid nodejs nextjs

COPY --from=builder /app/public ./public
COPY --from=builder --chown=1001:1001 /app/.next/standalone ./
COPY --from=builder --chown=1001:1001 /app/.next/static ./.next/static
COPY --from=builder --chown=1001:1001 /app/data/official-map-seed.json ./data/official-map-seed.json
COPY --from=builder --chown=1001:1001 /app/src/db/migrations ./src/db/migrations
COPY --from=builder --chown=1001:1001 /app/dist-cli ./dist-cli

RUN mkdir -p /var/lib/mapche/uploads && chown -R 1001:1001 /var/lib/mapche

USER nextjs
EXPOSE 3000

HEALTHCHECK --interval=15s --timeout=5s --start-period=15s --retries=5 \
  CMD node -e "fetch('http://127.0.0.1:3000/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

CMD ["node", "server.js"]

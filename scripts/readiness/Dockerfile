FROM node:24-bookworm-slim
WORKDIR /app
RUN corepack enable && corepack prepare pnpm@11.7.0 --activate
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile
COPY . .
ARG NEXT_PUBLIC_SUPABASE_ANON_KEY
ENV NEXT_PUBLIC_SUPABASE_ANON_KEY=$NEXT_PUBLIC_SUPABASE_ANON_KEY
ENV NEXT_PUBLIC_SUPABASE_URL=http://rtg-qa-auth:8000
ENV NEXT_PUBLIC_SITE_URL=https://localhost:3443
ENV NEXT_PUBLIC_GAME_ANALYTICS=0
ENV DATABASE_URL=postgresql://fixture:fixture@rtg-qa-db:5432/postgres
RUN test -n "$NEXT_PUBLIC_SUPABASE_ANON_KEY" && NEXT_TELEMETRY_DISABLED=1 pnpm build
ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
CMD ["node", "scripts/readiness/server.cjs"]

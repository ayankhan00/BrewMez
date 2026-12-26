# syntax=docker/dockerfile:1

# One image: the API and the built web files (spec 12.2, "one Docker container").
FROM node:20-bookworm-slim AS deps
# argon2 compiles itself when its ready-made binary is refused, as on Railway's builder.
RUN apt-get update && apt-get install -y --no-install-recommends python3 make g++ \
  && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY package.json package-lock.json ./
COPY packages/shared/package.json packages/shared/
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
RUN npm ci

FROM deps AS build
COPY tsconfig.base.json ./
COPY packages/shared packages/shared
COPY apps/web apps/web
ARG VITE_SENTRY_DSN=
ENV VITE_SENTRY_DSN=$VITE_SENTRY_DSN
RUN npm run web:build

FROM deps AS prod-deps
RUN npm prune --omit=dev

FROM node:20-bookworm-slim AS runtime
ENV NODE_ENV=production
# The API adds this host to the CSP so the browser can report errors to it.
ARG VITE_SENTRY_DSN=
ENV VITE_SENTRY_DSN=$VITE_SENTRY_DSN
WORKDIR /app
# Installed packages without the compilers or the development packages.
COPY --from=prod-deps /app ./
COPY --from=build /app/packages/shared packages/shared
COPY apps/api apps/api
COPY --from=build /app/apps/web/dist apps/web/dist
COPY docker-entrypoint.sh /app/docker-entrypoint.sh
RUN chmod +x /app/docker-entrypoint.sh
USER node
# Fail the build, not the first sign-in, when password hashing or the start command cannot load.
RUN node -e "require('argon2').hash('check').then(() => console.log('argon2 ok'))" && npx --no-install tsx --version
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=30s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||3000)+'/healthz').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
ENTRYPOINT ["/app/docker-entrypoint.sh"]
CMD ["npm", "run", "start", "-w", "@brewmez/api"]

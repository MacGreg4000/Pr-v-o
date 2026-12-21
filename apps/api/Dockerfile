FROM node:26-alpine
RUN npm install -g pnpm@12.30.1 && npm cache clean --force
WORKDIR /app
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/api/package.json apps/api/
COPY packages/shared/package.json packages/shared/
RUN pnpm install --prod --frozen-lockfile --filter "@preveo/api..."
COPY packages/shared packages/shared
COPY apps/api apps/api
# Les partages Synology donnent parfois des droits trop fermés aux fichiers copiés.
RUN chmod a+rX /app package.json && find apps packages -name node_modules -prune -o -exec chmod a+rX {} +
RUN mkdir -p /data/media && chown node:node /data/media
USER node
WORKDIR /app/apps/api
EXPOSE 3000
HEALTHCHECK --interval=10s --timeout=3s --start-period=30s CMD wget -qO- http://127.0.0.1:3000/api/health || exit 1
# Le serveur démarre sans les accès d'administration de la base, et seulement si la migration a réussi.
CMD ["sh", "-c", "node src/db/migrate.ts && exec env -u MIGRATION_DATABASE_URL -u APP_DB_PASSWORD -u ADMIN_PASSWORD node src/server.ts"]

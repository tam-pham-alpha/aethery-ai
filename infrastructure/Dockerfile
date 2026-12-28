FROM node:22-bookworm-slim
WORKDIR /srv
COPY package*.json ./
RUN npm ci --omit=dev --no-audit --no-fund
COPY packages ./packages
COPY apps/backend ./apps/backend
COPY apps/dashboard ./apps/dashboard
RUN chmod -R a+rX package*.json apps packages
USER node
CMD ["node", "--import", "tsx", "apps/backend/server.ts"]

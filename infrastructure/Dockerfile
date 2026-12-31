FROM node:22-bookworm-slim
WORKDIR /srv
COPY package*.json ./
RUN npm ci --omit=dev --no-audit --no-fund
COPY packages ./packages
COPY apps/backend ./apps/backend
COPY apps/dashboard ./apps/dashboard
RUN chmod -R a+rX package*.json apps packages
USER node
ENV NODE_ENV=production HOST=0.0.0.0
EXPOSE 3000
HEALTHCHECK --interval=5s --timeout=4s --retries=12 CMD ["node","-e","fetch('http://127.0.0.1:3000/health').then(r=>process.exit(r.ok?0:1))"]
CMD ["node", "--import", "tsx", "apps/backend/server.ts"]

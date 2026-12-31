FROM node:24-alpine

WORKDIR /app

# Copy package metadata first for clean layer caching
COPY package.json ./

# Copy application source
COPY server ./server
COPY public ./public
COPY scripts ./scripts
COPY capacitor.config.json ./

# Ensure data directory exists for SQLite
RUN mkdir -p /app/data

ENV NODE_ENV=production
ENV HOST=0.0.0.0
ENV PORT=3000
ENV DB_PATH=/app/data/never-break.db

EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:' + (process.env.PORT || 3000) + '/api/health').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"

CMD ["node", "--no-warnings", "server/index.js"]

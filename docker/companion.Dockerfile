# SiteLens companion / worker: full crawling, Chromium rendering, Lighthouse and axe-core.
FROM mcr.microsoft.com/playwright:v1.65.2-noble
WORKDIR /app
COPY package.json package-lock.json ./
COPY packages/core/package.json packages/core/
COPY packages/cli/package.json packages/cli/
COPY apps/web/package.json apps/web/
RUN npm ci --ignore-scripts --workspace sitelens --workspace @sitelens/core --include-workspace-root
COPY packages ./packages
COPY tsconfig.base.json ./
RUN npm run build:cli && npx playwright install chromium
ENV CHROME_PATH=""
EXPOSE 4317
# 0.0.0.0 inside the container; publish the port only to localhost on the host (see docker-compose.yml)
ENTRYPOINT ["node", "packages/cli/dist/index.js"]
CMD ["serve", "--host", "0.0.0.0", "--port", "4317", "--origin", "http://localhost:3000"]

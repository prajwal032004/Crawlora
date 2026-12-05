# SiteLens web app (Next.js) — self-hosted
FROM node:22-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
COPY packages/core/package.json packages/core/
COPY packages/cli/package.json packages/cli/
COPY apps/web/package.json apps/web/
RUN npm ci --omit=optional --ignore-scripts && npm install --no-save lightningcss-linux-x64-gnu @tailwindcss/oxide-linux-x64-gnu
COPY . .
RUN cp node_modules/axe-core/axe.min.js apps/web/public/axe.min.js && npm run build -w @sitelens/web

FROM node:22-slim
WORKDIR /app
ENV NODE_ENV=production PORT=3000
COPY --from=build /app /app
USER node
EXPOSE 3000
CMD ["npm", "run", "start", "-w", "@sitelens/web", "--", "-p", "3000", "-H", "0.0.0.0"]

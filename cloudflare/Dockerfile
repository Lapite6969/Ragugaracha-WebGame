# 게임 서버만 담는다. 화면 파일은 Cloudflare가 직접 내보낸다(wrangler.jsonc의 assets).
FROM node:24-alpine
WORKDIR /app
ENV NODE_ENV=production HOST=0.0.0.0 PORT=8080
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --no-audit --no-fund
COPY server.js security-headers.js online-multiplayer.js accounts.js shop.js skins.js skin-shop.js progress.js reports.js ai-commander.js ai-model.json bot-engine.js bot-brain.js bot-mind.js bot-words.js bot-life.js bot-life-words.js bot-life-cast.js bot-life-clues.js bot-life-hate.js bot-life-trust.js bot-life-heart.js cast.js boss-arts.js boss-round.js story-words.js story-tales.js lang.js lang-words.js page-language.js ./
COPY assets/story ./assets/story
EXPOSE 8080
CMD ["node", "server.js"]

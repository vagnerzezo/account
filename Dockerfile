FROM node:22-alpine

WORKDIR /app

COPY package*.json ./
COPY prisma ./prisma
COPY prisma.config.ts ./

# prisma.config.ts exige DIRECT_DATABASE_URL no generate — dummy só no build
ENV DATABASE_URL="postgresql://build:build@127.0.0.1:5432/build"
ENV DIRECT_DATABASE_URL="postgresql://build:build@127.0.0.1:5432/build"

RUN npm ci --ignore-scripts && npx prisma generate

COPY src ./src

ENV NODE_ENV=production
EXPOSE 3001

CMD ["sh", "-c", "npx prisma migrate deploy && node src/serve.js"]

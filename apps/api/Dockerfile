FROM node:20-bookworm-slim
RUN apt-get update -y && apt-get install -y openssl && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY package.json ./
RUN npm install
COPY . .
RUN npx prisma generate && npm run build
EXPOSE 3001
# `db push` keeps the demo zero-config; switch to `prisma migrate deploy` for real deployments.
CMD ["sh", "-c", "npx prisma db push --skip-generate && npx ts-node prisma/seed.ts; node dist/main"]

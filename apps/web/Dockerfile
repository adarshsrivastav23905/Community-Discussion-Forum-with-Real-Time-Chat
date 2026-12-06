FROM node:20-alpine
WORKDIR /app
# Rewrites and NEXT_PUBLIC_* are baked in at build time.
ARG API_URL=http://api:3001
ARG NEXT_PUBLIC_WS=http://localhost:4001
ENV API_URL=$API_URL NEXT_PUBLIC_WS=$NEXT_PUBLIC_WS
COPY package.json ./
RUN npm install
COPY . .
RUN npm run build
EXPOSE 3000
CMD ["npm", "start"]

FROM node:20-alpine
WORKDIR /app
COPY package.json ./
COPY server.js index.html ./
COPY src ./src
COPY styles ./styles
COPY sw ./sw
ENV NODE_ENV=production HOST=0.0.0.0 PORT=8000
EXPOSE 8000
USER node
CMD ["node", "server.js"]

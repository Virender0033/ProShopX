FROM node:22-alpine

WORKDIR /app

ENV NODE_ENV=production

COPY package*.json ./
RUN npm ci --omit=dev && mkdir -p logs && chown node:node logs

COPY --chown=node:node . .

USER node

EXPOSE 5004

CMD ["npm", "start"]

# Imagem base: Node 22 em Alpine. Ja traz o Yarn 1 (classico),
# que e a versao usada pelo yarn.lock do projeto ("yarn lockfile v1").
FROM node:22-alpine AS base
# Biblioteca de compatibilidade recomendada pelo Next.js para imagens Alpine.
RUN apk add --no-cache libc6-compat
ENV NEXT_TELEMETRY_DISABLED=1

# 1) Instala as dependencias exatamente como estao no yarn.lock.
FROM base AS deps
WORKDIR /app
COPY package.json yarn.lock ./
RUN yarn install --frozen-lockfile

# 2) Compila o projeto. As variaveis NEXT_PUBLIC_* precisam existir aqui,
#    porque o Next.js as grava no JavaScript enviado ao navegador.
FROM base AS builder
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .

ARG WEB_SAUDE_API_URL
ARG NEXT_PUBLIC_APP_NAME
ARG NEXT_PUBLIC_MAPBOX_TOKEN

ENV WEB_SAUDE_API_URL=$WEB_SAUDE_API_URL
ENV NEXT_PUBLIC_APP_NAME=$NEXT_PUBLIC_APP_NAME
ENV NEXT_PUBLIC_MAPBOX_TOKEN=$NEXT_PUBLIC_MAPBOX_TOKEN

RUN yarn build

# 3) Imagem final, pequena: so o servidor "standalone" e os arquivos estaticos.
FROM base AS runner
WORKDIR /app

ENV NODE_ENV=production
ENV PORT=3000
ENV HOSTNAME=0.0.0.0

COPY --from=builder --chown=node:node /app/public ./public
COPY --from=builder --chown=node:node /app/.next/standalone ./
COPY --from=builder --chown=node:node /app/.next/static ./.next/static

# Roda sem privilegios de root dentro do conteiner.
USER node

EXPOSE 3000

CMD ["node", "server.js"]

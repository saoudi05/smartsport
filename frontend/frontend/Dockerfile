# 1) construction de l'application Angular
FROM node:22-alpine AS build
WORKDIR /app
ENV NG_CLI_ANALYTICS=false
# meme version de npm que celle qui a cree package-lock.json (npm 10 le refuse)
RUN npm install -g npm@11.6.2
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY . .
RUN npm run build

# 2) serveur web : seulement les fichiers construits
FROM nginx:stable-alpine
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist/frontend/browser /usr/share/nginx/html
EXPOSE 80
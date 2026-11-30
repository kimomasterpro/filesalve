FROM mcr.microsoft.com/playwright:v1.49.0-noble

WORKDIR /app

# Instalamos solo dependencias de producción
COPY package.json ./
RUN npm install --omit=dev

# Copiamos el código fuente
COPY server.js ./
COPY src ./src
COPY public ./public

# Creamos la carpeta de caché con permisos adecuados
RUN mkdir -p /app/cache

ENV NODE_ENV=production
ENV PORT=3000
ENV MAX_CONCURRENT=2

EXPOSE 3000

CMD ["npm", "start"]
FROM node:24-slim
ENV NODE_ENV=production DATA_DIR=/app/data
WORKDIR /app
# TTS: edge-tts da la voz de Salomé y ffmpeg la convierte a Opus. edge-tts va sin versión fija para que cada
# despliegue traiga la última: Microsoft cambia seguido lo que exige.
# Música: yt-dlp baja el audio de YouTube y va sin versión fija por lo mismo.
RUN apt-get update && apt-get install -y --no-install-recommends ffmpeg python3-pip \
  && pip3 install --no-cache-dir --break-system-packages edge-tts "yt-dlp[default]" && rm -rf /var/lib/apt/lists/*
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force
COPY src ./src
RUN mkdir -p /app/data && chown node:node /app/data
USER node
HEALTHCHECK --interval=30s --timeout=5s --start-period=60s --retries=3 CMD ["node", "src/salud.js"]
CMD ["node", "src/index.js"]

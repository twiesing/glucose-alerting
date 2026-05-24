FROM node:20-slim AS agi-build
WORKDIR /build
RUN corepack enable
COPY agi/package.json agi/pnpm-lock.yaml ./
RUN pnpm install --frozen-lockfile
COPY agi/tsconfig.json ./
COPY agi/src ./src
RUN pnpm run build && pnpm prune --prod

FROM node:20-slim AS api-build
WORKDIR /build
RUN corepack enable
COPY api/package.json api/pnpm-lock.yaml ./
RUN pnpm install --frozen-lockfile
COPY api/tsconfig.json ./
COPY api/src ./src
RUN pnpm run build && pnpm prune --prod

FROM andrius/asterisk:20-cert AS asterisk
USER root
ENV DEBIAN_FRONTEND=noninteractive

RUN apt-get update && apt-get install -y --no-install-recommends \
      curl ca-certificates sox gettext-base gnupg \
    && curl -fsSL https://deb.nodesource.com/setup_20.x | bash - \
    && apt-get install -y --no-install-recommends nodejs \
    && rm -rf /var/lib/apt/lists/* /root/.cache

# Piper TTS (offline, German voice)
ARG PIPER_VERSION=2023.11.14-2
ARG PIPER_VOICE_BASE=https://huggingface.co/rhasspy/piper-voices/resolve/main/de/de_DE/thorsten/high
RUN curl -fsSL https://github.com/rhasspy/piper/releases/download/${PIPER_VERSION}/piper_linux_x86_64.tar.gz \
      | tar -xz -C /opt \
    && ln -s /opt/piper/piper /usr/local/bin/piper \
    && mkdir -p /opt/piper-voices \
    && curl -fsSL -o /opt/piper-voices/de_DE-thorsten-high.onnx "${PIPER_VOICE_BASE}/de_DE-thorsten-high.onnx" \
    && curl -fsSL -o /opt/piper-voices/de_DE-thorsten-high.onnx.json "${PIPER_VOICE_BASE}/de_DE-thorsten-high.onnx.json"

COPY --from=agi-build /build/dist /var/lib/asterisk/agi-bin/dist
COPY --from=agi-build /build/node_modules /var/lib/asterisk/agi-bin/node_modules
COPY --from=agi-build /build/package.json /var/lib/asterisk/agi-bin/package.json

RUN chmod +x /var/lib/asterisk/agi-bin/dist/main.js \
    && ln -s dist/main.js /var/lib/asterisk/agi-bin/glucose.js

COPY entrypoint.sh /usr/local/bin/entrypoint.sh
RUN chmod +x /usr/local/bin/entrypoint.sh

ENTRYPOINT ["/usr/local/bin/entrypoint.sh"]

FROM node:20-slim AS api
WORKDIR /app
COPY --from=api-build /build/dist ./dist
COPY --from=api-build /build/node_modules ./node_modules
COPY --from=api-build /build/package.json ./package.json
USER node
CMD ["node", "dist/main.js"]

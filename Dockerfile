# TRIPFLIP — 서버 + 정적 클라이언트(의존성 0). 이미지: ghcr.io/minseoky/tripflip
FROM node:22-alpine
LABEL org.opencontainers.image.source="https://github.com/minseoky/tripflip" \
      org.opencontainers.image.description="TRIPFLIP — psychedelic pixel alien coin-toss roguelike (web)" \
      org.opencontainers.image.licenses="MIT"
WORKDIR /app
ENV NODE_ENV=production PORT=8080 STORE_DIR=/data COOKIE_SECURE=true
# NAS(NFS) 소유자와 맞춘다(all_squash 1024:100). 이미지에는 passwd 항목이 필요하다.
RUN addgroup -S -g 100 users 2>/dev/null || true; adduser -S -u 1024 -G users tripflip 2>/dev/null || true; mkdir -p /data && chown 1024:100 /data
COPY package.json ./
COPY src ./src
COPY data ./data
COPY assets ./assets
COPY palette ./palette
USER 1024:100
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s CMD wget -qO- http://127.0.0.1:8080/healthz >/dev/null || exit 1
CMD ["node", "--max-old-space-size=160", "src/server/server.js"]

FROM rust:1.83-slim AS rust-builder
WORKDIR /build
COPY core ./core
RUN cd core && cargo build --release

FROM node:20-slim
WORKDIR /app
COPY --from=rust-builder /build/core/target/release/qx-core /usr/local/bin/qx-core
COPY api/package*.json ./api/
RUN cd api && npm ci --omit=dev
COPY api ./api
COPY sdk ./sdk

ENV NODE_ENV=production
ENV HOST=0.0.0.0
ENV PORT=4000
ENV QX_CORE_URL=http://127.0.0.1:7001
EXPOSE 4000

CMD sh -c "qx-core & sleep 1 && exec node api/src/server.js"

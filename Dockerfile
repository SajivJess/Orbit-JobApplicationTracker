FROM node:24.22.1-bookworm-slim AS checked
WORKDIR /app
COPY package.json server.mjs ./
COPY src ./src
COPY public ./public
COPY tests ./tests
RUN node --test tests/*.test.mjs

FROM node:24.22.1-bookworm-slim
ENV NODE_ENV=production ORBIT_HOST=0.0.0.0 ORBIT_PORT=4317 ORBIT_DATA_DIR=/data
WORKDIR /app
COPY --from=checked --chown=node:node /app/package.json /app/server.mjs ./
COPY --from=checked --chown=node:node /app/src ./src
COPY --from=checked --chown=node:node /app/public ./public
RUN mkdir /data && chown node:node /data
USER node
EXPOSE 4317
VOLUME ["/data"]
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s CMD node -e "fetch('http://127.0.0.1:4317/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "server.mjs"]

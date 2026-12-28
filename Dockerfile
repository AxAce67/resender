FROM node:24-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
# These values are visible in the browser. Never pass a secret here
ARG VITE_APPWRITE_ENDPOINT
ARG VITE_APPWRITE_PROJECT_ID
ARG VITE_SIGNUP_OPEN=false
ARG VITE_TURNSTILE_SITE_KEY=
ARG VITE_STATUS_PAGE=false
RUN test -n "$VITE_APPWRITE_ENDPOINT" && test -n "$VITE_APPWRITE_PROJECT_ID" && npm run build

FROM nginxinc/nginx-unprivileged:stable-alpine
COPY deploy/default.conf.template /etc/nginx/templates/default.conf.template
COPY --from=build /app/dist /usr/share/nginx/html
# Use Docker's DNS, so the upstream name is resolved per request instead of once at startup
ARG APPWRITE_HOST
RUN test -n "$APPWRITE_HOST"
# Kener's monitor-bars address for the status page. Leave it empty to go without
ARG STATUS_JSON_URL=
ENV STATUS_JSON_URL=${STATUS_JSON_URL} \
    INBOUND_HOST=resender-inbound.functions.${APPWRITE_HOST} \
    APPWRITE_ORIGIN=https://${APPWRITE_HOST} \
    APPWRITE_WS_ORIGIN=wss://${APPWRITE_HOST} \
    NGINX_ENTRYPOINT_LOCAL_RESOLVERS=1
EXPOSE 8080
# Check every second at first: Traefik sends no traffic until the container is healthy
HEALTHCHECK --interval=30s --timeout=3s --start-period=20s --start-interval=1s CMD wget -qO /dev/null http://127.0.0.1:8080/healthz || exit 1

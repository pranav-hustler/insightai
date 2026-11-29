FROM node:22-alpine AS builder

WORKDIR /app
COPY package.json package-lock.json* ./
RUN npm ci --no-audit --no-fund
COPY . .
ARG VITE_API_BASE_URL=
ENV VITE_API_BASE_URL=${VITE_API_BASE_URL}
RUN npm run build

FROM nginx:1.27-alpine

ENV PORT=80 \
    API_UPSTREAM=http://backend:8000

COPY nginx.conf /etc/nginx/templates/insightai.conf.template
COPY --from=builder /app/dist /usr/share/nginx/html

EXPOSE 80

HEALTHCHECK --interval=30s --timeout=5s --retries=3 \
    CMD sh -c 'wget -qO- http://127.0.0.1:${PORT}/ > /dev/null || exit 1'

CMD ["sh", "-c", "export DNS_RESOLVERS=$(awk '/^nameserver/{print ($2 ~ /:/ ? \"[\"$2\"]\" : $2)}' /etc/resolv.conf | tr '\\n' ' '); envsubst '${PORT} ${API_UPSTREAM} ${DNS_RESOLVERS}' < /etc/nginx/templates/insightai.conf.template > /etc/nginx/conf.d/default.conf && exec nginx -g 'daemon off;'"]

# Stage 1: Build static bundle
FROM node:22-alpine AS builder
WORKDIR /app

COPY package.json package-lock.json* ./
RUN npm ci

COPY . .

# Vite bakes VITE_* env vars into the bundle at build time
ARG VITE_GOOGLE_MAPS_API_KEY=""
ARG VITE_GOOGLE_MAPS_MAP_ID="DEMO_MAP_ID"
ARG VITE_API_BASE_URL="https://esic-campus-nav-api.onrender.com/api"
ARG VITE_WS_BASE_URL="wss://esic-campus-nav-api.onrender.com/ws"
ARG VITE_ENABLE_DEMO_AUTH="false"
ARG VITE_HELPLINE=""

ENV VITE_GOOGLE_MAPS_API_KEY=$VITE_GOOGLE_MAPS_API_KEY \
    VITE_GOOGLE_MAPS_MAP_ID=$VITE_GOOGLE_MAPS_MAP_ID \
    VITE_API_BASE_URL=$VITE_API_BASE_URL \
    VITE_WS_BASE_URL=$VITE_WS_BASE_URL \
    VITE_ENABLE_DEMO_AUTH=$VITE_ENABLE_DEMO_AUTH \
    VITE_HELPLINE=$VITE_HELPLINE

RUN npm run build

# Stage 2: Serve with nginx
FROM nginx:1.27-alpine AS runner
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=builder /app/dist /usr/share/nginx/html

EXPOSE 80
CMD ["nginx", "-g", "daemon off;"]

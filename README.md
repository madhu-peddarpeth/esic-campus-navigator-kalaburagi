# ESIC Campus Navigator — Kalaburagi

Real-time GPS Campus Navigation System with E-Buggy booking, driver dispatch, and admin fleet management for ESIC Medical College & Hospital, Kalaburagi.

## Prerequisites

- Node.js `>= 20`
- A Google Maps Platform JavaScript API key (with the **Maps JavaScript API** and **Routes API** enabled)

## Environment Variables

Copy `.env.example` to `.env.local` for local development, or configure these variables in your hosting provider's build settings:

| Variable | Required | Default | Description |
| --- | --- | --- | --- |
| `VITE_GOOGLE_MAPS_API_KEY` | Yes | — | Google Maps JavaScript API key (restrict by HTTP referrer to your deployed domain) |
| `VITE_GOOGLE_MAPS_MAP_ID` | No | `DEMO_MAP_ID` | Custom Map ID for `AdvancedMarker` in production |
| `VITE_API_BASE_URL` | No | `https://esic-campus-nav-api.onrender.com/api` | Backend REST API base URL |
| `VITE_WS_BASE_URL` | No | `wss://esic-campus-nav-api.onrender.com/ws` | Backend WebSocket URL for live buggy dispatch |
| `VITE_ENABLE_DEMO_AUTH` | No | `false` | Enables offline demo login buttons when `true` (keep `false` in production) |
| `VITE_HELPLINE` | No | — | Optional official helpline number shown on the login page footer |

> Note: Vite embeds `VITE_*` variables at **build time**, so rebuild whenever you change them.

## Local Development

```bash
npm ci
cp .env.example .env.local
# Add your VITE_GOOGLE_MAPS_API_KEY to .env.local
npm run dev
```

## Verification & Build

```bash
npm run typecheck
npm run build
npm run preview
```

## Deployment

This project builds to a static SPA in `dist/`. Preconfigured files are included for:

- **Vercel** (`vercel.json`): Import the repo/folder, set `VITE_GOOGLE_MAPS_API_KEY` (and optional API vars), and deploy.
- **Netlify** (`netlify.toml` + `public/_redirects`): Connect the repo, set env vars in Site configuration, and deploy.
- **Cloudflare Pages / Render Static Site** (`public/_redirects`): Build command `npm run build`, publish directory `dist`.
- **Docker / Cloud Run / VPS** (`Dockerfile` + `nginx.conf`):
  ```bash
  docker build \
    --build-arg VITE_GOOGLE_MAPS_API_KEY="YOUR_KEY" \
    --build-arg VITE_GOOGLE_MAPS_MAP_ID="YOUR_MAP_ID" \
    -t esic-campus-navigator .
  docker run -p 8080:80 esic-campus-navigator
  ```
  Health check endpoint: `GET /healthz`.

## Before Going Live (Manual Checklist)

1. Restrict `VITE_GOOGLE_MAPS_API_KEY` by HTTP referrer to your production domain in Google Cloud Console.
2. Create a production Map ID in Google Cloud Console and set `VITE_GOOGLE_MAPS_MAP_ID`.
3. Confirm CORS on your backend API (`VITE_API_BASE_URL`) allows your deployed frontend origin.
4. Optionally set `VITE_HELPLINE` to your official hospital/campus helpline number.
5. Deploy over **HTTPS** — browsers require a secure context (`https://` or `localhost`) for live GPS geolocation.

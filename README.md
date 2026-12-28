# ESIC Campus Navigator – Kalaburagi

E-Buggy booking, QR boarding pass, and OpenStreetMap navigation for
ESIC Medical College & Hospital, Kalaburagi (Gulbarga).

**Live site:** https://esic-campus-navigator-gulbarga.vercel.app  
**GitHub repo:** https://github.com/madhu-peddarpeth/esic-campus-navigator-kalaburagi

---

## Tech Stack

| Layer      | Technology                                      |
|------------|-------------------------------------------------|
| Frontend   | React 19, TypeScript, Vite 8, React Router 7    |
| Maps       | Leaflet 1.9 + OpenStreetMap tiles               |
| Routing    | OSRM public API (foot profile)                  |
| QR code    | qrcode.react (generation) + jsQR CDN (scanning) |
| Backend    | Node/Express on Render (esic-campus-nav-api)    |
| Database   | PostgreSQL (hosted on Render)                   |
| Deploy     | Vercel (frontend) + Render (backend)            |

---

## Download the project as ZIP

1. Open https://github.com/madhu-peddarpeth/esic-campus-navigator-kalaburagi
2. Click the green **Code** button → **Download ZIP**
3. Extract the ZIP on your laptop

---

## Run locally in VS Code

### Prerequisites

- Node.js 20 or later — https://nodejs.org
- VS Code — https://code.visualstudio.com
- Git — https://git-scm.com

### Steps

```bash
# 1. Clone the repo
git clone https://github.com/madhu-peddarpeth/esic-campus-navigator-kalaburagi.git
cd esic-campus-navigator-kalaburagi

# 2. Install dependencies
npm install

# 3. Create your local env file
cp .env.example .env
# (edit .env if you want to point at a local backend)

# 4. Start the dev server
npm run dev
```

Then open http://localhost:3000 in your browser.

### Useful VS Code extensions

- ESLint
- Prettier
- TypeScript and JavaScript Language Features (built-in)

---

## Environment Variables

Copy `.env.example` to `.env` and set these values:

| Variable              | Required | Description                                               |
|-----------------------|----------|-----------------------------------------------------------|
| `VITE_API_BASE_URL`   | No       | Backend REST API root. Defaults to the Render API.        |
| `VITE_WS_BASE_URL`    | No       | Backend WebSocket URL. Defaults to the Render WS.         |
| `VITE_ENABLE_DEMO_AUTH` | No     | `"true"` shows demo quick-login buttons. Use in dev only. |
| `VITE_HELPLINE`       | No       | Helpline number shown on the login footer.                |

For the **Vercel deployment**, set these same variables in  
**Vercel Dashboard → Project → Settings → Environment Variables**.

No secrets or passwords are needed in the frontend.  
The backend manages its own database credentials on Render.

---

## Project Structure

```
esic-campus-navigator-kalaburagi/
├── public/                  Static assets
├── src/
│   ├── components/
│   │   ├── GpsRouteLayer.tsx   OSRM route fetch + Leaflet polyline
│   │   ├── LeafletCampusMap.tsx  Full campus map component
│   │   └── Layout.tsx          App shell / nav bar
│   ├── context/
│   │   └── AuthContext.tsx     Login state (localStorage)
│   ├── data/
│   │   └── campusData.ts       All GPS coordinates, stop/building data
│   ├── hooks/
│   │   ├── useIsMobile.ts
│   │   └── useLiveGps.ts
│   ├── lib/
│   │   └── api.ts              REST API client (fetch wrapper)
│   ├── pages/
│   │   ├── BookPage.tsx        Visitor books ride → gets QR code
│   │   ├── DriverPage.tsx      Driver dashboard + QR scanner + map
│   │   ├── MyRidesPage.tsx     Visitor ride history + QR display
│   │   ├── MapPage.tsx         Full campus map + route planner
│   │   ├── HomePage.tsx
│   │   ├── LoginPage.tsx
│   │   ├── RegisterPage.tsx
│   │   ├── AdminPage.tsx
│   │   └── ProfilePage.tsx
│   ├── App.tsx
│   ├── main.tsx
│   └── index.css
├── .env.example             Environment variable template
├── .gitignore
├── index.html
├── package.json
├── tsconfig.json
├── vercel.json              Vercel deploy config (SPA rewrites + headers)
├── vite.config.ts
└── README.md
```

---

## Backend API – Key Endpoints

Base URL: `https://esic-campus-nav-api.onrender.com/api`

| Method | Path                        | Description                              |
|--------|-----------------------------|------------------------------------------|
| GET    | `/buggy/live`               | List all buggies with live status        |
| GET    | `/buggy/nearest/:stopCode`  | Nearest available buggies to a stop      |
| POST   | `/booking`                  | Create a new ride booking                |
| GET    | `/booking/:id`              | Get full booking details by UUID         |
| PATCH  | `/booking/:id/status`       | Update booking status (confirmed etc.)   |
| GET    | `/booking/driver/:buggyId`  | Bookings assigned to a buggy             |
| GET    | `/booking/my`               | Bookings for the logged-in user          |
| PATCH  | `/buggy/:id/telemetry`      | Driver updates buggy battery/status/seats|

### POST `/booking` – Request body

```json
{
  "pickup_stop_code": "BS01",
  "dropoff_stop_code": "BS03",
  "passenger_count": 1
}
```

### Response includes

```json
{
  "booking_id": "2d83e7f6-dc39-447e-9e5a-85169ca3069c",
  "status": "pending",
  "estimated_wait": "Waiting for available buggy"
}
```

---

## Database Schema (PostgreSQL)

The backend manages these main tables on Render PostgreSQL:

```sql
-- Buggy stops (matches campusData.ts BUGGY_STOPS)
CREATE TABLE stops (
  id          SERIAL PRIMARY KEY,
  code        VARCHAR(10) UNIQUE NOT NULL,  -- e.g. "BS01"
  name        VARCHAR(100) NOT NULL,
  lat         DOUBLE PRECISION NOT NULL,
  lng         DOUBLE PRECISION NOT NULL,
  is_active   BOOLEAN DEFAULT TRUE
);

-- E-Buggy vehicles
CREATE TABLE buggies (
  id              SERIAL PRIMARY KEY,
  vehicle_no      VARCHAR(20) UNIQUE NOT NULL,
  name            VARCHAR(60),
  driver_name     VARCHAR(80),
  driver_phone    VARCHAR(15),
  status          VARCHAR(20) DEFAULT 'idle',
  battery_pct     INTEGER DEFAULT 100,
  available_seats INTEGER DEFAULT 6,
  total_seats     INTEGER DEFAULT 6,
  current_stop_code VARCHAR(10),
  last_seen       TIMESTAMPTZ DEFAULT NOW()
);

-- Ride bookings
CREATE TABLE bookings (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id         INTEGER REFERENCES users(id),
  buggy_id        INTEGER REFERENCES buggies(id),
  pickup_stop_id  INTEGER REFERENCES stops(id) NOT NULL,
  dropoff_stop_id INTEGER REFERENCES stops(id) NOT NULL,
  passenger_count INTEGER DEFAULT 1,
  status          VARCHAR(20) DEFAULT 'pending',
                  -- pending | confirmed | picked_up | completed | cancelled
  scheduled_at    TIMESTAMPTZ,
  picked_up_at    TIMESTAMPTZ,
  completed_at    TIMESTAMPTZ,
  notes           TEXT,
  created_at      TIMESTAMPTZ DEFAULT NOW()
);
```

> The QR code embeds the booking `id` (UUID) plus stop names and coordinates.
> No separate QR table is needed — the driver's scanner calls `GET /booking/:id`
> to validate and retrieve journey details in real time.

---

## QR Code Flow (fixed in latest commit)

1. **Visitor books** (`BookPage.tsx`) → backend returns UUID  
2. **QR generated** client-side with `qrcode.react` encoding:
   ```json
   {
     "booking_id": "<full-uuid>",
     "pickup_code": "BS01",
     "pickup_lat": 17.31972,
     "pickup_lng": 76.87225,
     "dropoff_code": "BS03",
     "dropoff_lat": 17.32235,
     "dropoff_lng": 76.87395,
     "passengers": 1,
     "issued_at": "2026-12-28T17:00:00Z",
     "campus": "ESIC Hospital Kalaburagi"
   }
   ```
3. **Driver scans** (`DriverPage.tsx`) using `jsQR` via device camera  
4. **Backend validation** → `GET /api/booking/<uuid>` checks status  
5. **Map shown** → `LeafletCampusMap` + OSRM draws route  
6. **Two-leg navigation**: "Go to Pickup" then "Go to Destination"

---

## Deploy to Vercel

The repo is already connected to Vercel and auto-deploys on every push to `main`.

To deploy manually:

```bash
npm install -g vercel
vercel --prod
```

Required Vercel settings (already in `vercel.json`):
- Framework: Vite
- Build command: `npm run build`
- Output directory: `dist`
- SPA rewrite: `/(.*) → /index.html`
- Permissions-Policy header includes `camera=(self)` for QR scanning

---

## Demo Accounts (development only)

Set `VITE_ENABLE_DEMO_AUTH=true` to show quick-login buttons.

| Role    | Email            | Password  |
|---------|------------------|-----------|
| Admin   | admin@esic.in    | admin123  |
| Driver  | driver@esic.in   | driver123 |
| Staff   | staff@esic.in    | staff123  |
| Patient | patient@esic.in  | patient123|

---

## Latest Changes (commit `24fb3b0`)

- **QR payload now uses full UUID** – fixes driver scan validation  
- **QR embeds GPS coordinates** – map works even if stop code lookup fails  
- **Camera stops immediately** after first successful decode  
- **Duplicate scan prevention** via lock flag  
- **Backend validation** on every scan (cancelled/completed booking detection)  
- **Journey map panel** in Driver Dashboard with OSRM road route  
- **Two-leg navigation**: Go to Pickup → Go to Destination  
- **Driver booking list fallback** to localStorage when API returns empty

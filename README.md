# SmartBus Client (`where-my-burak`)

Next.js 16 (App Router) + TypeScript + React 19 web app for SmartBus passengers, drivers and operations staff, localized for Kolkata and Howrah, West Bengal.

## Features

**Responsive web app (mobile / tablet / desktop)**
- Fluid layouts for every public, driver and admin page: multi-column grids collapse progressively (4 → 2 → 1 columns), split map/list views stack on tablets, and the hero search stacks on phones.
- Collapsible mobile navigation menu (≤900px) with active-route highlighting, account actions and login/sign-up shortcuts; the desktop navbar is unchanged above 900px.
- Admin sidebar becomes a wrapping top navigation below 980px; admin data tables turn into labelled cards on phones (≤760px) and remain horizontally scrollable at in-between widths.
- Viewport-capped map heights on small screens, full-width filters and modal form fields, single-column stop rows in the route editor, and 16px inputs on phones to avoid iOS zoom.
- Explicit `viewport` metadata (`device-width`, `viewportFit: cover`) in the root layout.

**Appearance & localization**
- Dark mode / light mode toggle (Sun/Moon button) in the public navbar and admin sidebar; the choice is saved in `localStorage` (`smartbus-theme`) and applied before hydration so there is no flash. Defaults to the OS colour scheme on first visit.
- Dark-aware design tokens in `globals.css`, themed Leaflet popups/zoom controls and a dark map tile filter.
- Maps default to Kolkata (`22.5726, 88.3639`); driver manual GPS, admin route stop defaults, placeholders and copy reference Kolkata / Howrah localities.
- Seeded network lists 11 routes across Howrah district and Kolkata: Muchighata–Korunamoyee, Amta–Dharmatala, Amta–Airport, Amta–Sankrail, Amta–New Town, Amta–Uluberia, Amta–Mukundopur, Jhikhira–Howrah, Dehivursut–Howrah, Narit–Howrah and Udoinarayanpur–New Town.

**Passenger**
- Home with hero search, live network map and active trip list.
- Search routes by route number/name/stop and find nearby active buses using browser geolocation.
- Route directory and route details with stops, map polyline, live buses and favorites (login required).
- Live map with bus markers, stale/offline indicators, popups and trip links.
- Trip tracking page: moving bus marker, route polyline, stop timeline, estimated ETA per stop, last-updated time, stale/offline banner, deviation warning, delay notices, Socket.IO realtime when signed in (REST polling otherwise).
- Login/register, notifications with unread count, favorites.

**Driver Console (`/driver`)**
- Shows only the signed-in driver’s assigned trips.
- Start/end assigned trip (server verifies the driver), GPS sharing via browser `watchPosition` throttled to ~3s and sent through Socket.IO `bus:location` with REST `/tracking/location` fallback, permission/GPS error states, accepted-update counter, manual coordinates fallback for desktop demos, incident reporting, active-trip map and recent GPS points.

**Admin / Dispatcher Dashboard (`/admin`)**
- Role-guarded shell (server enforces roles too), dashboard KPIs, fleet map, recent trips.
- Buses CRUD/deactivate/reactivate, Drivers CRUD (creates driver account + license profile), Routes with dynamic ordered stops, Trips scheduling/edit/cancel, Users creation + super-admin-only activation, Incidents status updates, Reports with date range, 7-day chart and audit logs.
- Admin live fleet map with `fleet:location` realtime updates, stale indicators and driver context.

## Quick start (local only)

Requires the API server at `http://localhost:5000` (see `../server/README.md`).

```powershell
cd client
Copy-Item .env.example .env.local   # already present; NEXT_PUBLIC_API_URL=http://localhost:5000
npm install
npm run dev                         # http://localhost:3000
```

Production build locally:

```powershell
npm run build
npm run start
```

Other scripts: `npm run typecheck`.

Demo accounts are listed on the login page (Super Admin, Dispatcher, two Drivers, Passenger). They are seeded by the server on first start, e.g.:

- Admin: `admin@smartbus.local` / `Admin@123`
- Driver (active trip): `driver@smartbus.local` / `Driver@123`
- Passenger: `passenger@smartbus.local` / `Passenger@123`

## Environment

| Variable | Default | Purpose |
| --- | --- | --- |
| `NEXT_PUBLIC_API_URL` | `http://localhost:5000` | API + Socket.IO origin |
| `NEXT_PUBLIC_SITE_URL` | `http://localhost:3000` | Public URL of this app |
| `NEXT_PUBLIC_GOOGLE_AUTH` | `false` | Reserved toggle; not required locally |
| `NEXT_PUBLIC_SOCKET_ENABLED` | `true` | Set `false` on Vercel Functions (REST polling instead of Socket.IO) |

`.env.local` is git-ignored because this workspace’s pre-existing copy contains a Vercel token. Never commit real secrets.

## Deploying to Vercel

```powershell
vercel link --project where-my-burak-client
vercel env add NEXT_PUBLIC_API_URL production --value "https://where-my-burak-server.vercel.app" --yes
vercel env add NEXT_PUBLIC_SITE_URL production --value "https://where-my-burak-client.vercel.app" --yes
vercel env add NEXT_PUBLIC_SOCKET_ENABLED production --value "false" --yes
vercel deploy --prod --yes
```

Production deployment: https://where-my-burak-client.vercel.app (API: https://where-my-burak-server.vercel.app). On Vercel, Socket.IO is disabled because Functions are not long-lived; the UI automatically polls REST and the Driver Console uses the REST location fallback.

## Structure

```
src/app/(public)/         home, live, search, routes, routes/[routeId], tracking/[tripId],
                          login, register, driver, notifications, favorites
src/app/admin/            layout + dashboard, live-map, buses, drivers, routes, trips,
                          users, incidents, reports
src/components/           Navbar, Footer, ThemeToggle, MapView (Leaflet/OpenStreetMap), Modal, StatusBadge
src/hooks/useLiveTrips.ts live query + Socket.IO room joins/cache updates
src/lib/                  api client, auth context, providers, theme helpers, socket singleton, types, format helpers
```

## Map & realtime notes

- Maps use Leaflet + OpenStreetMap tiles (no API key required locally); bus markers are CSS `divIcon` pins so no image assets are needed. The default map center is Kolkata (`22.5726, 88.3639`); dark mode applies a CSS filter to the tile pane and themed popups/controls.
- Anonymous visitors poll REST every 6–15s. Signed-in users get Socket.IO updates; the server still authorizes every room join and location payload.
- All timestamps are rendered in the browser’s local timezone. ETA values always show an “estimated” note.

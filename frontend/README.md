# AutoWays frontend

React + Vite web app for the AutoWays smart motorway system. It talks to the Express backend in `../backend` through a REST API and has four role-based portals:

| Role | Route | What it does |
| --- | --- | --- |
| Motorist | `/motorist` | M-Tag wallet top-up, trips, pay e-challans |
| Toll Supervisor | `/toll` | Lane barriers, plaza trips, gate scan simulator |
| Patrol Dispatcher | `/patrol` | Fleet status, dispatch units to incidents, clear incidents |
| Admin | `/admin` | KPIs and Chart.js dashboards (revenue, traffic, violations, response times) |

`/` (Home) shows public motorway statistics and `/login` signs users in with a JWT.

## Run locally

1. Start the backend first (see the root README). By default it listens on port 5000.
2. Create your environment file:
   ```
   cp .env.example .env
   ```
   `VITE_API_URL` must point at the backend API, for example `http://localhost:5000/api`.
3. Install and start:
   ```
   npm install
   npm run dev
   ```
   Open the URL Vite prints (usually http://localhost:5173).

## Scripts

| Command | Purpose |
| --- | --- |
| `npm run dev` | Start the dev server with hot reload |
| `npm run build` | Production build into `dist/` |
| `npm run preview` | Serve the production build locally |
| `npm run lint` | Run oxlint |

## Structure

```
src/
├── api.js              axios instance (adds the JWT, redirects to /login on 401)
├── context/            AuthProvider + useAuth hook
├── components/         Navbar, ProtectedRoute, Badge, StatCard, GateScan
├── pages/              Home, Login, MotoristPortal, TollSupervisor, PatrolDispatch, AdminDashboard
├── utils/format.js     fmt (date/time) and rs (rupee amounts)
└── theme.css           the app's single stylesheet
```

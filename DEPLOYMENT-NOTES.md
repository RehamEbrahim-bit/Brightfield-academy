# Brightfield Academy demo deployment

This repository contains the frontend, Express API, shared schema, and the demo SQL backup.

## Important
- Use demo data only. The current API has no authentication/authorization. Anyone who can reach the API can read and change records.
- Keep database credentials in the hosting provider's environment-variable settings. Never commit `.env` files.
- Render's free web service may sleep after inactivity, so the first request after a quiet period can be slow.
- The SQL backup is for importing into a separate hosted MySQL-compatible database. It does not provision a database by itself.

## Backend (Render)
A `render.yaml` blueprint is included. Create a new Blueprint from this repository in Render. Create/provision a MySQL-compatible database separately, then set `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, and `DB_NAME` in the Render service environment. Set `ALLOWED_ORIGINS` to the exact deployed frontend origin (for example `https://your-demo.example`). Render supplies `PORT` automatically.

After deploy, verify `https://YOUR-API.onrender.com/api/health` returns `connected: true`.

## Frontend
Set `VITE_API_BASE_URL` to `https://YOUR-API.onrender.com/api` in the frontend hosting provider before building. The current frontend is a TanStack Start app configured through `@lovable.dev/vite-tanstack-config` with a Cloudflare-oriented Nitro build; verify the provider build output and runtime before sharing the URL. Do not assume a static-only deployment will run SSR routes.

## SQL
Import `school_management_backup.sql` into the separate hosted MySQL-compatible database using its SQL import tool. Confirm all 11 tables and demo rows exist before sharing the frontend URL.

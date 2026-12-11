# Brightfield Academy - Local Backend API

This backend is the local Express + MySQL API for the Brightfield Academy frontend.

## Required project layout

The backend expects the shared schema at:

`../frontend/shared/schema.ts`

Keep the `backend` and `frontend` folders side by side inside `Brightfield-Academy`.

## Setup (Windows)

1. Start **MySQL** from XAMPP.
2. Copy `.env.example` to `.env`.
3. Edit `.env` with your local MySQL username, password, and database name.
4. Open Command Prompt in the `backend` folder and run:

   ```cmd
   npm install
   npm run check:db
   npm run dev
   ```

5. Confirm the API health endpoint in your browser:

   `http://127.0.0.1:3001/api/health`

A successful response reports `connected: true`.

## Frontend connection

In `frontend/.env` (create it if it does not exist), set:

`VITE_API_BASE_URL=http://127.0.0.1:3001/api`

Restart the frontend dev server after changing environment variables.

The frontend must allow requests from `http://localhost:8080` or `http://127.0.0.1:8080`, matching `ALLOWED_ORIGINS` in backend `.env`. If your frontend uses a different port, update `ALLOWED_ORIGINS` accordingly.

## Hosted portal authentication

The deployed portal now requires an administrator login. Configure these variables in the backend hosting provider (Vercel → Project → Settings → Environment Variables):

- `ADMIN_USERNAME`: the administrator login name.
- `ADMIN_PASSWORD`: a long, unique administrator password.
- `JWT_SECRET`: a cryptographically random secret of at least 32 characters.

Redeploy the backend after adding or changing these variables. Do not put these secrets in frontend variables, source code, or GitHub. API access uses a signed bearer token that expires after 8 hours. The frontend stores it only for the current browser tab session and provides a Sign out control.

Generate a suitable JWT secret locally with Node.js:

```bash
node -e "console.log(require('node:crypto').randomBytes(48).toString('hex'))"
```

The login endpoint is `POST /api/auth/login`. All other `/api/*` endpoints require the issued token.

## API routes

- `GET /api/health`
- `GET /api/dashboard`
- `GET /api/records/:table`
- `GET /api/records/:table/:id`
- `GET /api/records/:table/:id/dependencies`
- `POST /api/records/:table`
- `PATCH /api/records/:table/:id`
- `DELETE /api/records/:table/:id`

## Important notes

- This API binds to loopback only and is intended for local development on this computer.
- It does not create the database or import SQL automatically. The `school_management` database and its tables must already exist.
- Do not share `.env`; it contains local database credentials.
- The legacy `index.js` is not used by these scripts and is intentionally not included in this package.
- The archive contains the backend files assembled from the code supplied in the conversation. It has not been tested against your actual XAMPP database or your local schema file.

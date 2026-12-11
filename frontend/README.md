# Brightfield Academy Portal

React school management portal with a separately run Node.js/Express/mysql2 API for your existing XAMPP MySQL database. The React frontend retains TanStack Start and TanStack Router, as required by this project's platform. No replacement database is used.

## Included

Dashboard and complete create/view/edit/delete/search/filter modules for Admissions, Students, Teachers, Classes, Subjects, Class Subjects, Attendance, Exams, Grades, Fees, and Payments. Relationship selectors, schema validation, paginated tables, connection checks, and restricted-delete messages are included.

## Prerequisites

- Node.js 22 or later and Bun 1.3 or later.
- XAMPP MySQL running, with your existing `school_management` database and all approved tables. The schema targets MySQL 8.0.16+; some XAMPP releases ship MariaDB, so check your installed server's compatibility.
- A MySQL account with SELECT, INSERT, UPDATE, and DELETE privileges on this database. Do not grant schema-altering permissions to the application.

**Back up your school database first. Do not execute `local-server/schema-reference.sql` against your existing database.** It is an unchanged reference copy, not an installation or migration script. The application does not create or alter tables.

## Run locally with XAMPP

1. Extract the source ZIP and open a terminal in the extracted project folder.
2. Install frontend dependencies:

   ```sh
   bun install
   ```

3. Copy root `.env.example` to `.env.local`. It contains `VITE_API_BASE_URL=http://127.0.0.1:3001/api`. This direct local address is the verified setup. Never put database passwords in a `VITE_` variable.
4. Open a second terminal in `local-server`, install dependencies, and copy `.env.example` to `.env`:

   ```sh
   bun install
   ```

5. In `local-server/.env`, set DB_HOST, DB_PORT, DB_USER, DB_PASSWORD, and DB_NAME to your existing XAMPP connection. The sample uses `127.0.0.1`, port `3306`, and database `school_management`; replace the sample account with your actual account. Blank password is only appropriate if your local account is genuinely configured that way.
6. Start MySQL in the XAMPP control panel. From the `local-server` terminal, test the real connection:

   ```sh
   bun run check:db
   ```

   This performs `SELECT 1` and checks that the 11 tables and approved columns can be read. It makes no writes. A success means the connection was actually tested; a failed check must be resolved before claiming a connection. It is not a complete audit of database constraints.
7. Start the API in that terminal:

   ```sh
   bun run dev
   ```

8. In the project-root terminal, start the frontend:

   ```sh
   bun run dev -- --port 8080
   ```

9. Open `http://localhost:8080`. The browser calls the local API at `127.0.0.1:3001/api`. The portal displays a connected status only after real data is read. You can also test the connection from the top-right connection settings. An optional standard Vite proxy for `/school-api` is included, but the Lovable sandbox does not forward that proxy; use the direct address above.

The API's startup message does not claim that MySQL is connected. `http://127.0.0.1:3001/api/health` reports success only after a successful query.

### Connection troubleshooting

- Connection refused: start XAMPP MySQL and check DB_PORT; start the API on API_PORT 3001.
- Access denied: correct the local MySQL account/password and privileges.
- Database/table unavailable: confirm the existing database name and schema, without overwriting it.
- API unavailable: check both terminal windows. Restart the frontend after changing `.env.local`.
- If you change API_PORT, change VITE_API_BASE_URL too; if using the optional proxy, update its target in `vite.config.ts`.
- A browser using a different local origin needs that origin in ALLOWED_ORIGINS. Use explicit local origins only.

## Database fidelity

`shared/schema.ts` mirrors the uploaded SQL. The application preserves all 11 tables, field names, SQL types, nullability, defaults, primary and foreign keys, ENUM values, and the unique student admission link. All foreign keys remain ON UPDATE CASCADE / ON DELETE RESTRICT. Existing linked records are checked before deletion, with MySQL enforcing the final restriction.

There are no invented status ENUMs for attendance or fees, payment methods remain open text, teacher email is not made unique, and grades/attendance are not made unique. Admissions do not have to be approved to create a student because that rule does not exist in the supplied schema. Decimal values remain strings and DATE values remain calendar-date strings. No currency, authentication tables, seed data, or schema changes are added.

## API

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/api/health` | Read-only real connection check |
| GET | `/api/dashboard` | Real counts, status counts, amounts, recent records, attendance |
| GET | `/api/records/:table` | Search/filter/paginated list |
| GET | `/api/records/:table/:id` | Read a record |
| POST | `/api/records/:table` | Create a record |
| PATCH | `/api/records/:table/:id` | Update approved editable fields |
| GET | `/api/records/:table/:id/dependencies` | Identify linked records |
| DELETE | `/api/records/:table/:id` | Delete only when relationships permit |

Lists accept `search`, `page`, `limit` (1–100), `filterField`, `filterValue`, `sort`, and `direction` (ASC/DESC). Names are allowlisted; values are parameterized. Mutations accept exact schema fields only; generated primary keys are read-only. Errors include a useful message and validation field errors where applicable.

## Tests and verification

From the root:

```sh
bun run test -- --maxWorkers=2
```

From `local-server`:

```sh
bun run test
bun run check:db
```

The retained tests validate schema fidelity and API behavior. API unit tests use a controlled database substitute and do not touch your real database. Browser checks and real MySQL checks performed during delivery are documented in `VERIFICATION.md`.

For your own end-to-end check, use a separate test database created from the unchanged schema, not live school records. Create a test admission/class/student, read and edit them, search/filter for them, confirm that deleting a referenced admission/class is blocked, then delete dependents before parents. Repeat related module checks in dependency order: class/teacher/subject → class_subject → exam → grade; student → attendance/fee → payment. Do not run destructive test operations on your live school database.

## Hosting and security boundaries

The full application is intended to run locally. The hosted Lovable frontend cannot reach your XAMPP localhost automatically. The Express API is a separate Node process and is not deployed by Lovable. Without an API configuration, preview displays explicit unavailable-data states rather than fabricated school records.

The local API binds to loopback only. It has no login or internet-facing access controls because the approved schema contains no user/role tables. CORS is not authentication. Do not expose it through a public tunnel, bind it publicly, or host it on the internet without a separately designed authentication/security layer. Database credentials stay in local environment files, never in source or a download. The hosted portal remains disconnected from your local database until an actual supported deployment connection is configured and tested.

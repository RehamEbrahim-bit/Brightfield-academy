# Brightfield Academy

School Management System built with a frontend, backend API, and MySQL database.

## Project links

- **Live website:** https://brightfield-academy-2yhh.vercel.app/
- **GitHub repository:** https://github.com/RehamEbrahim-bit/Brightfield-academy

## Repository structure

- `frontend/` — web application.
- `backend/` — API and server-side logic.
- `database/` — database backup and setup files (add the team's approved SQL backup here).

## Database setup

1. Install MySQL or use an existing MySQL server.
2. Create a new, empty database for local development (for example, `school_management`).
3. Import the approved SQL backup from the `database/` folder using MySQL Workbench (**Server → Data Import**) or the MySQL command line.
4. Configure the backend's local environment variables using the example configuration, if provided.
5. Install backend and frontend dependencies using the instructions in their respective folders, then start each application.

> **Important:** Import the backup into a new/empty database. The backup may drop and recreate tables. Never import it into the live production database.

## Environment variables and security

- Do not commit `.env` files, database passwords, JWT secrets, API tokens, or production credentials.
- Each team member should create their own local environment file from the project's example configuration and use their own development database credentials.
- The deployed website uses the production API and database; local development should use local configuration.

## Sample data

The database backup contains sample/test records for demonstration and development. These records should not be represented as verified real-world student records.

## Notes for contributors

- Work on a separate branch when making changes.
- Test changes locally before opening a pull request.
- Do not run destructive SQL scripts against the production database.

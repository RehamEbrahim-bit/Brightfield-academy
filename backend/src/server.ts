import 'dotenv/config';
import { createDatabase } from './database.ts';
import { createApp } from './app.ts';

const db = createDatabase();
const isProduction = process.env['NODE_ENV'] === 'production';
const host = isProduction ? '0.0.0.0' : (process.env['API_HOST'] ?? '127.0.0.1');

const origins = (process.env['ALLOWED_ORIGINS'] ??
  'http://localhost:8080,http://127.0.0.1:8080')
  .split(',')
  .map(value => value.trim())
  .filter(Boolean);

const port = Number(process.env['PORT'] ?? process.env['API_PORT'] ?? 3001);
const app = createApp(db, origins);

const server = app.listen(port, host, () => {
  console.log(`Brightfield local API listening at http://${host}:${port}`);
  console.log('Check /api/health to verify the database connection.');
});

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.on(signal, () => {
    server.close(() => {
      void db.end().then(() => process.exit(0));
    });
  });
}

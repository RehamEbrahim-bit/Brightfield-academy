
import mysql from 'mysql2/promise';
import 'dotenv/config';

export function createDatabase() {
  if (!process.env['DB_HOST'] || !process.env['DB_USER'] || !process.env['DB_NAME']) {
    throw new Error('Set DB_HOST, DB_USER, DB_NAME, and database credentials in backend/.env.');
  }

  const isCloud = process.env['DB_SSL'] === 'true';

  return mysql.createPool({
    host: process.env['DB_HOST'],
    port: Number(process.env['DB_PORT'] ?? 3306),
    user: process.env['DB_USER'],
    password: process.env['DB_PASSWORD'] ?? '',
    database: process.env['DB_NAME'],
    ssl: isCloud
      ? {
          minVersion: 'TLSv1.2',
          rejectUnauthorized: true
        }
      : undefined,
    waitForConnections: true,
    connectionLimit: 5,
    connectTimeout: 10000,
    dateStrings: true,
    decimalNumbers: false,
    charset: 'utf8mb4',
    multipleStatements: false
  });
}

import 'dotenv/config';
import { createDatabase } from './database.ts';
import { tables } from '../../frontend/shared/schema.ts';

async function check() {
  const db = createDatabase();
  try {
    await db.execute('SELECT 1 AS connected');
    for (const table of tables) {
      const columns = [table.pk, ...table.fields.map(field => field.name)]
        .map(name => `\`${name}\``).join(', ');
      await db.execute(`SELECT ${columns} FROM \`${table.name}\` LIMIT 0`);
    }
    console.log('MySQL connection tested successfully; all approved tables and columns are readable. No records were changed.');
  } finally {
    await db.end();
  }
}

check().catch(error => {
  console.error('Connection check failed. Verify XAMPP MySQL is running, credentials, privileges, and existing schema.');
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});

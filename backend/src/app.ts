import express, { type ErrorRequestHandler } from 'express';
import cors from 'cors';
import {
  tables, getTable, dependentTables, validateRecord, ValidationError,
  type Table, type Row
} from '../../frontend/shared/schema.ts';

export interface Database {
  execute(sql: string, values?: unknown[]): Promise<[any, any]>;
}

class HttpError extends Error {
  constructor(public status: number, message: string, public errors: Record<string, string> = {}) {
    super(message);
  }
}

const quote = (name: string) => `\`${name}\``;

export function mysqlError(error: unknown): { status: number; message: string } {
  const code = (error as { code?: string })?.code;
  if (code === 'ER_DUP_ENTRY') return { status: 409, message: 'This admission is already linked to another student.' };
  if (code === 'ER_ROW_IS_REFERENCED_2') return { status: 409, message: 'This record is used by other records and cannot be deleted.' };
  if (code === 'ER_NO_REFERENCED_ROW_2') return { status: 422, message: 'A selected related record no longer exists. Refresh and select it again.' };
  if (['ECONNREFUSED', 'ETIMEDOUT', 'ER_ACCESS_DENIED_ERROR', 'ER_BAD_DB_ERROR', 'ENOTFOUND', 'PROTOCOL_CONNECTION_LOST'].includes(code ?? '')) {
    return { status: 503, message: 'MySQL is unavailable. Check XAMPP and the local API database configuration.' };
  }
  return { status: 500, message: 'The database request could not be completed.' };
}

function parseId(raw: string): number {
  if (!/^-?\d+$/.test(raw) || !Number.isInteger(Number(raw)) || Number(raw) < -2147483648 || Number(raw) > 2147483647) {
    throw new HttpError(400, 'Invalid record ID.');
  }
  return Number(raw);
}

function pickTable(name: string): Table {
  const table = getTable(name);
  if (!table) throw new HttpError(404, 'Unknown record module.');
  return table;
}

function positivePage(raw: unknown, fallback: number, maximum: number): number {
  if (raw === undefined) return fallback;
  if (typeof raw !== 'string' || !/^\d+$/.test(raw) || Number(raw) < 1 || Number(raw) > maximum) {
    throw new HttpError(400, 'Invalid pagination.');
  }
  return Number(raw);
}

export function listQuery(table: Table, query: Record<string, unknown>) {
  const page = positivePage(query['page'], 1, 1000000);
  const limit = positivePage(query['limit'], 10, 100);
  const search = typeof query['search'] === 'string' ? query['search'].slice(0, 255) : '';
  const conditions: string[] = [];
  const values: unknown[] = [];

  if (search.trim()) {
  const columns = [table.pk, ...table.fields.map(field => field.name)];

  conditions.push(
    `(${columns.map(name =>
      `LOWER(COALESCE(CAST(${quote(name)} AS CHAR), '')) LIKE LOWER(?)`
    ).join(' OR ')})`
  );

  const pattern = `%${search.trim()}%`;
  values.push(...columns.map(() => pattern));
}

  const filterField = query['filterField'];
  const filterValue = query['filterValue'];
  if (filterField) {
    if (typeof filterField !== 'string' || !table.fields.some(field => field.name === filterField) || typeof filterValue !== 'string') {
      throw new HttpError(400, 'Invalid filter.');
    }
    if (filterValue.trim() !== '') {
  conditions.push(
    `LOWER(CAST(${quote(filterField)} AS CHAR)) LIKE LOWER(?)`
  );
  values.push(`%${filterValue.trim()}%`);
    }
  }

  const sort = typeof query['sort'] === 'string' ? query['sort'] : table.pk;
  if (sort !== table.pk && !table.fields.some(field => field.name === sort)) throw new HttpError(400, 'Invalid sort column.');
  const direction = query['direction'] ?? 'DESC';
  if (direction !== 'ASC' && direction !== 'DESC') throw new HttpError(400, 'Invalid sort direction.');

  const where = conditions.length ? ` WHERE ${conditions.join(' AND ')}` : '';
  return {
    sql: `SELECT * FROM ${quote(table.name)}${where} ORDER BY ${quote(sort)} ${direction} LIMIT ${limit} OFFSET ${(page - 1) * limit}`,
    countSql: `SELECT COUNT(*) AS total FROM ${quote(table.name)}${where}`,
    values, page, limit
  };
}

async function readRecord(db: Database, table: Table, id: number): Promise<Row> {
  const [rows] = await db.execute(`SELECT * FROM ${quote(table.name)} WHERE ${quote(table.pk)} = ?`, [id]);
  const row = rows[0];
  if (!row) throw new HttpError(404, 'Record not found.');
  return row;
}

async function validateRelationships(db: Database, table: Table, values: Row, ownId?: number) {
  for (const field of table.fields) {
    const id = values[field.name];
    if (!field.reference || id === undefined || id === null) continue;
    const reference = pickTable(field.reference);
    const [rows] = await db.execute(`SELECT ${quote(reference.pk)} FROM ${quote(reference.name)} WHERE ${quote(reference.pk)} = ?`, [id]);
    if (!rows.length) throw new HttpError(422, `${field.label} does not exist.`, { [field.name]: 'Select an existing record.' });

    if (field.unique) {
      const [duplicates] = await db.execute(
        `SELECT ${quote(table.pk)} FROM ${quote(table.name)} WHERE ${quote(field.name)} = ?${ownId !== undefined ? ` AND ${quote(table.pk)} <> ?` : ''} LIMIT 1`,
        ownId !== undefined ? [id, ownId] : [id]
      );
      if (duplicates.length) {
        throw new HttpError(409, 'This admission is already linked to another student.', {
          [field.name]: 'An admission can be linked to only one student.'
        });
      }
    }
  }
}

async function dependencies(db: Database, table: Table, id: number) {
  const output: { table: string; label: string; count: number }[] = [];
  for (const relation of dependentTables(table.name)) {
    const [rows] = await db.execute(
      `SELECT COUNT(*) AS total FROM ${quote(relation.table.name)} WHERE ${quote(relation.field.name)} = ?`, [id]
    );
    const count = Number(rows[0]?.total ?? 0);
    if (count) output.push({ table: relation.table.name, label: relation.table.label, count });
  }
  return output;
}

export function createApp(db: Database, origins = ['http://localhost:8080', 'http://127.0.0.1:8080']) {
  const app = express();
  app.disable('x-powered-by');

  app.use(cors({
    origin(origin, callback) {
      if (!origin || origins.includes(origin)) callback(null, true);
      else callback(new HttpError(403, 'This browser origin is not allowed.'));
    }
  }));
  app.use(express.json({ limit: '512kb' }));

  app.get('/api/health', async (_req, res) => {
    await db.execute('SELECT 1 AS connected');
    res.json({ connected: true, message: 'MySQL connection tested successfully.' });
  });

  app.get('/api/dashboard', async (_req, res) => {
    const counts: Record<string, number> = {};
    for (const table of tables) {
      const [rows] = await db.execute(`SELECT COUNT(*) AS total FROM ${quote(table.name)}`);
      counts[table.name] = Number(rows[0]?.total ?? 0);
    }
    const [statuses] = await db.execute('SELECT status, COUNT(*) AS total FROM admission GROUP BY status');
    const [recentAdmissions] = await db.execute('SELECT * FROM admission ORDER BY admission_id DESC LIMIT 5');
    const [recentPayments] = await db.execute(
      'SELECT p.*, f.fee_type, s.first_name, s.last_name FROM payment p JOIN fee f ON f.fee_id = p.fee_id JOIN student s ON s.student_id = f.student_id ORDER BY p.payment_id DESC LIMIT 5'
    );
    const [fees] = await db.execute('SELECT COALESCE(SUM(amount), 0) AS total FROM fee');
    const [payments] = await db.execute('SELECT COALESCE(SUM(amount_paid), 0) AS total FROM payment');
    const [attendance] = await db.execute(
      'SELECT attendance_date AS date, COUNT(*) AS count FROM attendance GROUP BY attendance_date ORDER BY attendance_date DESC LIMIT 7'
    );

    res.json({
      counts,
      admissions: Object.fromEntries(statuses.map((row: any) => [row.status, Number(row.total)])),
      recentAdmissions,
      recentPayments,
      feesTotal: String(fees[0]?.total ?? '0.00'),
      paymentsTotal: String(payments[0]?.total ?? '0.00'),
      attendance: attendance.reverse()
    });
  });

  app.get('/api/records/:table', async (req, res) => {
    const table = pickTable(req.params.table);
    const query = listQuery(table, req.query);
    const [rows] = await db.execute(query.sql, query.values);
    const [count] = await db.execute(query.countSql, query.values);
    res.json({ rows, total: Number(count[0]?.total ?? 0), page: query.page, limit: query.limit });
  });

  app.get('/api/records/:table/:id/dependencies', async (req, res) => {
    const table = pickTable(req.params.table);
    const id = parseId(req.params.id);
    await readRecord(db, table, id);
    res.json({ dependencies: await dependencies(db, table, id) });
  });

  app.get('/api/records/:table/:id', async (req, res) => {
    const table = pickTable(req.params.table);
    res.json(await readRecord(db, table, parseId(req.params.id)));
  });

  app.post('/api/records/:table', async (req, res) => {
    const table = pickTable(req.params.table);
    const values = validateRecord(table, req.body);
    await validateRelationships(db, table, values);
    const names = Object.keys(values);
    const [result] = await db.execute(
      `INSERT INTO ${quote(table.name)} (${names.map(quote).join(', ')}) VALUES (${names.map(() => '?').join(', ')})`,
      Object.values(values)
    );
    res.status(201).json(await readRecord(db, table, Number(result.insertId)));
  });

  app.patch('/api/records/:table/:id', async (req, res) => {
    const table = pickTable(req.params.table);
    const id = parseId(req.params.id);
    const values = validateRecord(table, req.body, true);
    await readRecord(db, table, id);
    await validateRelationships(db, table, values, id);
    await db.execute(
      `UPDATE ${quote(table.name)} SET ${Object.keys(values).map(name => `${quote(name)} = ?`).join(', ')} WHERE ${quote(table.pk)} = ?`,
      [...Object.values(values), id]
    );
    res.json(await readRecord(db, table, id));
  });

  app.delete('/api/records/:table/:id', async (req, res) => {
    const table = pickTable(req.params.table);
    const id = parseId(req.params.id);
    await readRecord(db, table, id);
    const related = await dependencies(db, table, id);
    if (related.length) {
      throw new HttpError(409, `Cannot delete: linked ${related.map(item => `${item.label.toLowerCase()} (${item.count})`).join(', ')} exist.`);
    }
    const [result] = await db.execute(`DELETE FROM ${quote(table.name)} WHERE ${quote(table.pk)} = ?`, [id]);
    if (!result.affectedRows) throw new HttpError(404, 'Record not found.');
    res.status(204).end();
  });

  app.use((_req, _res, next) => next(new HttpError(404, 'API endpoint not found.')));

  const errorHandler: ErrorRequestHandler = (error, _req, res, _next) => {
    if (error instanceof ValidationError) {
      res.status(422).json({ message: error.message, errors: error.errors });
      return;
    }
    if (error instanceof HttpError) {
      res.status(error.status).json({ message: error.message, errors: error.errors });
      return;
    }
    if (error?.type === 'entity.parse.failed') {
      res.status(400).json({ message: 'Invalid JSON request.' });
      return;
    }
    if (error?.type === 'entity.too.large') {
      res.status(413).json({ message: 'The record is too large.' });
      return;
    }
    const mapped = mysqlError(error);
    res.status(mapped.status).json({ message: mapped.message });
  };

  app.use(errorHandler);
  return app;
}

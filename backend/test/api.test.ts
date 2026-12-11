import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import { createApp, listQuery, mysqlError, type Database } from '../src/app.ts';
import { tables, getTable, type Table } from '../../shared/schema.ts';
function fixture(table: Table) { return Object.fromEntries(table.fields.map(field => [field.name, field.reference ? 1 : field.type === 'date' ? '2026-12-05' : field.type === 'decimal' ? '1.25' : field.type === 'integer' ? 1 : field.choices ? field.choices[0] : field.required ? 'Test' : null])); }
async function withApp(db: Database, run: (url: string) => Promise<void>) {
  const server = createApp(db).listen(0, '127.0.0.1');
  await new Promise<void>(resolve => server.once('listening', resolve));
  const address = server.address() as AddressInfo;
  try { await run(`http://127.0.0.1:${address.port}/api`); } finally { await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve())); }
}
for (const table of tables) test(`${table.name}: parameterized create, read, update, list and delete`, async () => {
  let saved: Record<string, unknown> | null = null;
  const queries: { sql: string; values: unknown[] }[] = [];
  const db: Database = { async execute(sql, values = []) {
    queries.push({ sql, values });
    if (sql.startsWith('INSERT')) { saved = { ...fixture(table), [table.pk]: 7 }; return [{ insertId: 7 }, []]; }
    if (sql.startsWith('UPDATE')) { const field = table.fields[0]; if (!field) throw new Error('No field'); if (saved) saved[field.name] = values[0]; return [{ affectedRows: 1 }, []]; }
    if (sql.startsWith('DELETE')) { saved = null; return [{ affectedRows: 1 }, []]; }
    if (sql.includes('COUNT(*)')) return [[{ total: sql.includes(' WHERE ') ? 0 : saved ? 1 : 0 }], []];
    if (sql.includes(`SELECT * FROM \`${table.name}\``)) return [saved ? [saved] : [], []];
    if (sql.includes(`SELECT \`${table.pk}\` FROM \`${table.name}\``)) return [[], []];
    return [[{ related_id: 1 }], []];
  }};
  await withApp(db, async url => {
    let response = await fetch(`${url}/records/${table.name}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(fixture(table)) });
    assert.equal(response.status, 201); assert.equal((await response.json())[table.pk], 7);
    response = await fetch(`${url}/records/${table.name}/7`); assert.equal(response.status, 200); assert.equal((await response.json())[table.pk], 7);
    const first = table.fields[0]; if (!first) throw new Error('No field');
    const edited = first.type === 'date' ? '2026-12-06' : first.type === 'decimal' ? '2.50' : first.type === 'integer' || first.reference ? 2 : 'Edited';
    response = await fetch(`${url}/records/${table.name}/7`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ [first.name]: edited }) });
    assert.equal(response.status, 200); assert.equal((await response.json())[first.name], edited);
    response = await fetch(`${url}/records/${table.name}?search=Test&page=1&limit=10`); assert.equal(response.status, 200); assert.ok(Array.isArray((await response.json()).rows));
    response = await fetch(`${url}/records/${table.name}/7`, { method: 'DELETE' }); assert.equal(response.status, 204);
    response = await fetch(`${url}/records/${table.name}/7`); assert.equal(response.status, 404);
    const insert = queries.find(item => item.sql.startsWith('INSERT'));
    assert.ok(insert?.sql.includes('VALUES (?, ')); assert.ok(!insert?.sql.includes("'Test'"));
  });
});
test('unknown tables and unknown editable columns are rejected', async () => { const db: Database = { async execute() { throw new Error('Must not query'); } }; await withApp(db, async url => { assert.equal((await fetch(`${url}/records/users`)).status, 404); assert.equal((await fetch(`${url}/records/class`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ class_name: 'A', grade_level: '1', invented: 'x' }) })).status, 422); }); });
test('unique admission mapping prevents a second student', async () => { const db: Database = { async execute() { return [[{ admission_id: 1 }], []]; } }; const table = getTable('student'); if (!table) throw new Error('Table missing'); await withApp(db, async url => { const response = await fetch(`${url}/records/student`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(fixture(table)) }); assert.equal(response.status, 409); assert.match((await response.json()).message, /already linked/); }); });
test('missing foreign keys prevent writes', async () => { const db: Database = { async execute() { return [[], []]; } }; const table = getTable('exam'); if (!table) throw new Error('Table missing'); await withApp(db, async url => { const response = await fetch(`${url}/records/exam`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(fixture(table)) }); assert.equal(response.status, 422); }); });
test('every referenced table refuses deletion when dependents exist', async () => {
  for (const name of ['admission','student','teacher','class','subject','class_subject','exam','fee']) {
    let deleted = false;
    const db: Database = { async execute(sql) { if (sql.startsWith('DELETE')) deleted = true; return [sql.includes('COUNT') ? [{ total: 2 }] : [{ id: 1 }], []]; } };
    await withApp(db, async url => { assert.equal((await fetch(`${url}/records/${name}/1`, { method: 'DELETE' })).status, 409); assert.equal(deleted, false); });
  }
});
test('parameterized search escapes wildcards; filters and sort are allowlisted', () => { const table = getTable('student'); if (!table) throw new Error('Missing table'); const query = listQuery(table, { search: "x' OR 1=1 --%", filterField: 'gender', filterValue: 'Male', sort: 'first_name', direction: 'ASC' }); assert.ok(!query.sql.includes("x'")); assert.ok(query.values.includes('Male')); assert.ok(query.values.some(value => String(value).includes('=%'))); assert.throws(() => listQuery(table, { sort: 'DROP TABLE student' })); assert.throws(() => listQuery(table, { filterField: 'invented', filterValue: 'x' })); assert.throws(() => listQuery(table, { limit: '101' })); });
test('maps duplicate, foreign-key, restricted-delete, and database-unavailable errors', () => { assert.equal(mysqlError({ code: 'ER_DUP_ENTRY' }).status, 409); assert.equal(mysqlError({ code: 'ER_NO_REFERENCED_ROW_2' }).status, 422); assert.equal(mysqlError({ code: 'ER_ROW_IS_REFERENCED_2' }).status, 409); assert.equal(mysqlError({ code: 'ECONNREFUSED' }).status, 503); assert.ok(!mysqlError({ message: 'password=private' }).message.includes('private')); });
test('health reports connection success only after a successful query', async () => { const db: Database = { async execute() { throw { code: 'ECONNREFUSED' }; } }; await withApp(db, async url => { const response = await fetch(`${url}/health`); assert.equal(response.status, 503); }); });

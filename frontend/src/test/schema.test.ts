import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { tables, getTable, dependentTables, validateRecord, ValidationError, type Field, type Table } from '../../shared/schema';
function table(name: string) { const result = getTable(name); if (!result) throw new Error(name); return result; }
function fixture(item: Table): Record<string, unknown> { return Object.fromEntries(item.fields.map(field => [field.name, value(field)])); }
function value(field: Field) { if (field.reference || field.type === 'integer') return 1; if (field.type === 'date') return '2026-12-05'; if (field.type === 'decimal') return '123.45'; if (field.choices) return field.choices[0]; return field.required ? 'Example' : null; }
describe('Approved schema', () => {
  const sql = readFileSync('local-server/schema-reference.sql', 'utf8');
  it('preserves exactly the 11 approved tables', () => { const names = [...sql.matchAll(/CREATE TABLE (\w+)/g)].map(match => match[1]).sort(); expect(tables.map(item => item.name).sort()).toEqual(names); expect(tables).toHaveLength(11); });
  for (const item of tables) {
    it(`${item.name}: preserves exact column types, primary key, foreign keys and NOT NULL rules`, () => {
      const block = sql.match(new RegExp(`CREATE TABLE ${item.name} \\(([\\s\\S]*?)\\) ENGINE=InnoDB;`))?.[1];
      if (!block) throw new Error('SQL block missing');
      expect(block).toContain(`${item.pk} INT AUTO_INCREMENT PRIMARY KEY`);
      for (const field of item.fields) {
        const declaration = block.match(new RegExp(`^\\s*${field.name} ([^\\n]+)(?:\\n\\s+(NOT NULL[^\\n]+))?`, 'm'))?.slice(1).filter(Boolean).join(' ');
        expect(declaration?.startsWith(field.sqlType)).toBe(true);
        expect(declaration?.includes('NOT NULL')).toBe(field.required);
        expect(declaration?.includes('UNIQUE') ?? false).toBe(field.unique ?? false);
        if (field.reference) expect(block).toMatch(new RegExp(`FOREIGN KEY \\(${field.name}\\)\\s*REFERENCES ${field.reference}\\(${table(field.reference).pk}\\)\\s*ON UPDATE CASCADE\\s*ON DELETE RESTRICT`));
      }
      const sqlColumns = [...block.matchAll(/^\s*(\w+) (?:INT|VARCHAR|TEXT|DATE|DECIMAL|ENUM)/gm)].map(match => match[1]);
      expect([item.pk, ...item.fields.map(field => field.name)]).toEqual(sqlColumns);
    });
    it(`${item.name}: accepts a schema-valid record and rejects a missing required field`, () => { const record = fixture(item); expect(Object.keys(validateRecord(item, record))).toHaveLength(item.fields.length); const required = item.fields.find(field => field.required && !field.default); if (!required) throw new Error('Missing test field'); delete record[required.name]; expect(() => validateRecord(item, record)).toThrow(ValidationError); });
    it(`${item.name}: refuses invented columns and changes to the primary key`, () => { expect(() => validateRecord(item, { ...fixture(item), invented: 'x' })).toThrow(ValidationError); expect(() => validateRecord(item, { ...fixture(item), [item.pk]: 1 })).toThrow(ValidationError); });
  }
  it('uses only Male and Female for both gender ENUMs', () => { for (const name of ['admission','student']) { const item = table(name); expect(item.fields.find(field => field.name === 'gender')?.choices).toEqual(['Male','Female']); expect(() => validateRecord(item, { ...fixture(item), gender: 'Other' })).toThrow(ValidationError); } });
  it('uses exactly Pending, Approved, Rejected and the non-null Pending admission default', () => { const item = table('admission'); expect(item.fields.find(field => field.name === 'status')?.choices).toEqual(['Pending','Approved','Rejected']); expect(item.fields.find(field => field.name === 'status')?.required).toBe(true); const record = fixture(item); delete record['status']; expect(validateRecord(item, record)['status']).toBe('Pending'); expect(() => validateRecord(item, { ...record, status: null })).toThrow(ValidationError); expect(() => validateRecord(item, { ...record, status: 'Enrolled' })).toThrow(ValidationError); });
  it('preserves unique admission_id only, without making email or class-subject assignments unique', () => { expect(tables.flatMap(item => item.fields.filter(field => field.unique).map(field => `${item.name}.${field.name}`))).toEqual(['student.admission_id']); });
  it('allows open VARCHAR attendance and fee statuses and payment methods', () => { expect(validateRecord(table('attendance'), { ...fixture(table('attendance')), status: 'Excused' })['status']).toBe('Excused'); expect(validateRecord(table('fee'), { ...fixture(table('fee')), status: 'Custom' })['status']).toBe('Custom'); expect(validateRecord(table('payment'), { ...fixture(table('payment')), payment_method: 'Custom method' })['payment_method']).toBe('Custom method'); });
  it('preserves DECIMAL(6,2) scores and DECIMAL(10,2) financial amounts without float conversion', () => { expect(validateRecord(table('grade'), { ...fixture(table('grade')), score: '9999.99' })['score']).toBe('9999.99'); expect(() => validateRecord(table('grade'), { ...fixture(table('grade')), score: '10000.00' })).toThrow(); expect(() => validateRecord(table('grade'), { ...fixture(table('grade')), score: '1.001' })).toThrow(); expect(validateRecord(table('payment'), { ...fixture(table('payment')), amount_paid: '99999999.99' })['amount_paid']).toBe('99999999.99'); expect(() => validateRecord(table('payment'), { ...fixture(table('payment')), amount_paid: '100000000.00' })).toThrow(); });
  it('does not invent nonnegative amount restrictions', () => { expect(validateRecord(table('fee'), { ...fixture(table('fee')), amount: '-1.00' })['amount']).toBe('-1.00'); });
  it('rejects invalid calendar dates but accepts leap days', () => { expect(() => validateRecord(table('exam'), { ...fixture(table('exam')), exam_date: '2026-02-30' })).toThrow(); expect(validateRecord(table('exam'), { ...fixture(table('exam')), exam_date: '2024-02-29' })['exam_date']).toBe('2024-02-29'); });
  it('preserves VARCHAR limits', () => { expect(() => validateRecord(table('class'), { ...fixture(table('class')), class_name: 'a'.repeat(51) })).toThrow(); expect(validateRecord(table('class'), { ...fixture(table('class')), class_name: 'a'.repeat(50) })['class_name']).toHaveLength(50); });
  it('identifies all relationships which restrict class and student deletion', () => { expect(dependentTables('class').map(item => item.table.name).sort()).toEqual(['attendance','class_subject','student']); expect(dependentTables('student').map(item => item.table.name).sort()).toEqual(['attendance','fee','grade']); expect(dependentTables('payment')).toEqual([]); });
});

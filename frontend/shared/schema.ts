// This metadata mirrors the approved SQL; it never creates or alters the database.
export type TableName = 'admission' | 'student' | 'teacher' | 'class' | 'subject' | 'class_subject' | 'attendance' | 'exam' | 'grade' | 'fee' | 'payment';
export type Row = Record<string, string | number | null>;
export interface Field { name: string; label: string; type: 'text' | 'textarea' | 'integer' | 'decimal' | 'date' | 'enum'; required: boolean; sqlType: string; maxLength?: number; maxBytes?: number; precision?: number; scale?: number; choices?: string[]; reference?: TableName; unique?: boolean; default?: string }
export interface Table { name: TableName; label: string; singular: string; pk: string; fields: Field[] }
export const tables: Table[] = [
  {
    "name": "admission",
    "label": "Admissions",
    "singular": "admission",
    "pk": "admission_id",
    "fields": [
      {
        "name": "applicant_first_name",
        "label": "Applicant first name",
        "type": "text",
        "required": true,
        "sqlType": "VARCHAR(50)",
        "maxLength": 50
      },
      {
        "name": "applicant_last_name",
        "label": "Applicant last name",
        "type": "text",
        "required": true,
        "sqlType": "VARCHAR(50)",
        "maxLength": 50
      },
      {
        "name": "date_of_birth",
        "label": "Date of birth",
        "type": "date",
        "required": true,
        "sqlType": "DATE"
      },
      {
        "name": "gender",
        "label": "Gender",
        "type": "enum",
        "required": true,
        "sqlType": "ENUM('Male', 'Female')",
        "choices": [
          "Male",
          "Female"
        ]
      },
      {
        "name": "address",
        "label": "Address",
        "type": "text",
        "required": false,
        "sqlType": "VARCHAR(255)",
        "maxLength": 255
      },
      {
        "name": "phone",
        "label": "Phone",
        "type": "text",
        "required": false,
        "sqlType": "VARCHAR(20)",
        "maxLength": 20
      },
      {
        "name": "application_date",
        "label": "Application date",
        "type": "date",
        "required": true,
        "sqlType": "DATE"
      },
      {
        "name": "status",
        "label": "Status",
        "type": "enum",
        "required": true,
        "sqlType": "ENUM('Pending', 'Approved', 'Rejected')",
        "choices": [
          "Pending",
          "Approved",
          "Rejected"
        ],
        "default": "Pending"
      }
    ]
  },
  {
    "name": "student",
    "label": "Students",
    "singular": "student",
    "pk": "student_id",
    "fields": [
      {
        "name": "first_name",
        "label": "First name",
        "type": "text",
        "required": true,
        "sqlType": "VARCHAR(50)",
        "maxLength": 50
      },
      {
        "name": "last_name",
        "label": "Last name",
        "type": "text",
        "required": true,
        "sqlType": "VARCHAR(50)",
        "maxLength": 50
      },
      {
        "name": "date_of_birth",
        "label": "Date of birth",
        "type": "date",
        "required": true,
        "sqlType": "DATE"
      },
      {
        "name": "phone",
        "label": "Phone",
        "type": "text",
        "required": false,
        "sqlType": "VARCHAR(20)",
        "maxLength": 20
      },
      {
        "name": "gender",
        "label": "Gender",
        "type": "enum",
        "required": true,
        "sqlType": "ENUM('Male', 'Female')",
        "choices": [
          "Male",
          "Female"
        ]
      },
      {
        "name": "admission_date",
        "label": "Admission date",
        "type": "date",
        "required": true,
        "sqlType": "DATE"
      },
      {
        "name": "address",
        "label": "Address",
        "type": "text",
        "required": false,
        "sqlType": "VARCHAR(255)",
        "maxLength": 255
      },
      {
        "name": "class_id",
        "label": "Class",
        "type": "integer",
        "required": true,
        "sqlType": "INT",
        "reference": "class"
      },
      {
        "name": "admission_id",
        "label": "Admission",
        "type": "integer",
        "required": true,
        "sqlType": "INT",
        "reference": "admission",
        "unique": true
      }
    ]
  },
  {
    "name": "teacher",
    "label": "Teachers",
    "singular": "teacher",
    "pk": "teacher_id",
    "fields": [
      {
        "name": "first_name",
        "label": "First name",
        "type": "text",
        "required": true,
        "sqlType": "VARCHAR(50)",
        "maxLength": 50
      },
      {
        "name": "last_name",
        "label": "Last name",
        "type": "text",
        "required": true,
        "sqlType": "VARCHAR(50)",
        "maxLength": 50
      },
      {
        "name": "email",
        "label": "Email",
        "type": "text",
        "required": true,
        "sqlType": "VARCHAR(100)",
        "maxLength": 100
      },
      {
        "name": "specialization",
        "label": "Specialization",
        "type": "text",
        "required": false,
        "sqlType": "VARCHAR(100)",
        "maxLength": 100
      },
      {
        "name": "phone",
        "label": "Phone",
        "type": "text",
        "required": false,
        "sqlType": "VARCHAR(20)",
        "maxLength": 20
      },
      {
        "name": "hire_date",
        "label": "Hire date",
        "type": "date",
        "required": true,
        "sqlType": "DATE"
      }
    ]
  },
  {
    "name": "class",
    "label": "Classes",
    "singular": "class",
    "pk": "class_id",
    "fields": [
      {
        "name": "class_name",
        "label": "Class name",
        "type": "text",
        "required": true,
        "sqlType": "VARCHAR(50)",
        "maxLength": 50
      },
      {
        "name": "grade_level",
        "label": "Grade level",
        "type": "text",
        "required": true,
        "sqlType": "VARCHAR(20)",
        "maxLength": 20
      },
      {
        "name": "room",
        "label": "Room",
        "type": "text",
        "required": false,
        "sqlType": "VARCHAR(20)",
        "maxLength": 20
      }
    ]
  },
  {
    "name": "subject",
    "label": "Subjects",
    "singular": "subject",
    "pk": "subject_id",
    "fields": [
      {
        "name": "subject_name",
        "label": "Subject name",
        "type": "text",
        "required": true,
        "sqlType": "VARCHAR(100)",
        "maxLength": 100
      },
      {
        "name": "description",
        "label": "Description",
        "type": "textarea",
        "required": false,
        "sqlType": "TEXT",
        "maxBytes": 65535
      }
    ]
  },
  {
    "name": "class_subject",
    "label": "Class Subjects",
    "singular": "class subject",
    "pk": "class_subject_id",
    "fields": [
      {
        "name": "class_id",
        "label": "Class",
        "type": "integer",
        "required": true,
        "sqlType": "INT",
        "reference": "class"
      },
      {
        "name": "subject_id",
        "label": "Subject",
        "type": "integer",
        "required": true,
        "sqlType": "INT",
        "reference": "subject"
      },
      {
        "name": "teacher_id",
        "label": "Teacher",
        "type": "integer",
        "required": true,
        "sqlType": "INT",
        "reference": "teacher"
      }
    ]
  },
  {
    "name": "attendance",
    "label": "Attendance",
    "singular": "attendance record",
    "pk": "attendance_id",
    "fields": [
      {
        "name": "attendance_date",
        "label": "Attendance date",
        "type": "date",
        "required": true,
        "sqlType": "DATE"
      },
      {
        "name": "status",
        "label": "Status",
        "type": "text",
        "required": true,
        "sqlType": "VARCHAR(20)",
        "maxLength": 20
      },
      {
        "name": "student_id",
        "label": "Student",
        "type": "integer",
        "required": true,
        "sqlType": "INT",
        "reference": "student"
      },
      {
        "name": "class_id",
        "label": "Class",
        "type": "integer",
        "required": true,
        "sqlType": "INT",
        "reference": "class"
      },
      {
        "name": "teacher_id",
        "label": "Teacher",
        "type": "integer",
        "required": true,
        "sqlType": "INT",
        "reference": "teacher"
      }
    ]
  },
  {
    "name": "exam",
    "label": "Exams",
    "singular": "exam",
    "pk": "exam_id",
    "fields": [
      {
        "name": "exam_name",
        "label": "Exam name",
        "type": "text",
        "required": true,
        "sqlType": "VARCHAR(100)",
        "maxLength": 100
      },
      {
        "name": "exam_date",
        "label": "Exam date",
        "type": "date",
        "required": true,
        "sqlType": "DATE"
      },
      {
        "name": "max_score",
        "label": "Max score",
        "type": "decimal",
        "required": true,
        "sqlType": "DECIMAL(6,2)",
        "precision": 6,
        "scale": 2
      },
      {
        "name": "class_subject_id",
        "label": "Class subject",
        "type": "integer",
        "required": true,
        "sqlType": "INT",
        "reference": "class_subject"
      }
    ]
  },
  {
    "name": "grade",
    "label": "Grades",
    "singular": "grade",
    "pk": "grade_id",
    "fields": [
      {
        "name": "exam_id",
        "label": "Exam",
        "type": "integer",
        "required": true,
        "sqlType": "INT",
        "reference": "exam"
      },
      {
        "name": "score",
        "label": "Score",
        "type": "decimal",
        "required": true,
        "sqlType": "DECIMAL(6,2)",
        "precision": 6,
        "scale": 2
      },
      {
        "name": "student_id",
        "label": "Student",
        "type": "integer",
        "required": true,
        "sqlType": "INT",
        "reference": "student"
      }
    ]
  },
  {
    "name": "fee",
    "label": "Fees",
    "singular": "fee",
    "pk": "fee_id",
    "fields": [
      {
        "name": "fee_type",
        "label": "Fee type",
        "type": "text",
        "required": true,
        "sqlType": "VARCHAR(50)",
        "maxLength": 50
      },
      {
        "name": "amount",
        "label": "Amount",
        "type": "decimal",
        "required": true,
        "sqlType": "DECIMAL(10,2)",
        "precision": 10,
        "scale": 2
      },
      {
        "name": "due_date",
        "label": "Due date",
        "type": "date",
        "required": true,
        "sqlType": "DATE"
      },
      {
        "name": "status",
        "label": "Status",
        "type": "text",
        "required": true,
        "sqlType": "VARCHAR(20)",
        "maxLength": 20
      },
      {
        "name": "student_id",
        "label": "Student",
        "type": "integer",
        "required": true,
        "sqlType": "INT",
        "reference": "student"
      }
    ]
  },
  {
    "name": "payment",
    "label": "Payments",
    "singular": "payment",
    "pk": "payment_id",
    "fields": [
      {
        "name": "payment_date",
        "label": "Payment date",
        "type": "date",
        "required": true,
        "sqlType": "DATE"
      },
      {
        "name": "amount_paid",
        "label": "Amount paid",
        "type": "decimal",
        "required": true,
        "sqlType": "DECIMAL(10,2)",
        "precision": 10,
        "scale": 2
      },
      {
        "name": "payment_method",
        "label": "Payment method",
        "type": "text",
        "required": true,
        "sqlType": "VARCHAR(30)",
        "maxLength": 30
      },
      {
        "name": "fee_id",
        "label": "Fee",
        "type": "integer",
        "required": true,
        "sqlType": "INT",
        "reference": "fee"
      }
    ]
  }
];
export function getTable(name: string): Table | undefined { return tables.find(table => table.name === name); }
export function displayLabel(table: Table, row: Row): string {
  const candidate = row['first_name'] ? `${row['first_name']} ${row['last_name'] ?? ''}` : row['applicant_first_name'] ? `${row['applicant_first_name']} ${row['applicant_last_name'] ?? ''}` : row['class_name'] ?? row['subject_name'] ?? row['exam_name'] ?? row['fee_type'];
  if (candidate) return `${candidate} · #${row[table.pk]}`;
  if (table.name === 'class_subject') return `Class #${row['class_id']} / Subject #${row['subject_id']} · #${row[table.pk]}`;
  return `${table.singular} #${row[table.pk]}`;
}
export function dependentTables(name: TableName) {
  return tables.flatMap(table => table.fields.filter(field => field.reference === name).map(field => ({ table, field })));
}
export class ValidationError extends Error {
  constructor(public errors: Record<string, string>) { super('Please check the highlighted fields.'); this.name = 'ValidationError'; }
}
export function validateRecord(table: Table, input: unknown, partial = false): Row {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new ValidationError({ form: 'Expected a record.' });
  const values = input as Record<string, unknown>, errors: Record<string, string> = {}, output: Row = {};
  for (const name of Object.keys(values)) if (!table.fields.some(field => field.name === name)) errors[name] = 'Unknown or read-only field.';
  for (const field of table.fields) {
    let value = values[field.name];
    if (value === undefined && partial) continue;
    if (value === undefined && field.default !== undefined) value = field.default;
    if (value === undefined || value === null || (value === '' && field.type !== 'text' && field.type !== 'textarea')) {
      if (field.required) errors[field.name] = `${field.label} is required.`;
      else output[field.name] = null;
      continue;
    }
    const text = String(value);
    if (field.type === 'integer') {
      if (!/^-?\d+$/.test(text) || !Number.isSafeInteger(Number(text)) || Number(text) < -2147483648 || Number(text) > 2147483647) errors[field.name] = 'Enter a valid MySQL INT.';
      else output[field.name] = Number(text);
    } else if (field.type === 'decimal') {
      const match = /^-?(\d+)(?:\.(\d+))?$/.exec(text);
      if (!match || (match[1]?.replace(/^0+/, '').length ?? 0) > (field.precision ?? 0) - (field.scale ?? 0) || (match[2]?.length ?? 0) > (field.scale ?? 0)) errors[field.name] = `Enter a decimal matching ${field.sqlType}.`;
      else output[field.name] = text;
    } else if (field.type === 'date') {
      const date = new Date(`${text}T00:00:00Z`);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(text) || text < '1000-01-01' || Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== text) errors[field.name] = 'Enter a valid calendar date (1000–9999).';
      else output[field.name] = text;
    } else {
      if (typeof value !== 'string') errors[field.name] = 'Enter text.';
      else if (field.choices && !field.choices.includes(text)) errors[field.name] = `Choose ${field.choices.join(' or ')}.`;
      else if (field.maxLength && Array.from(text).length > field.maxLength) errors[field.name] = `Maximum ${field.maxLength} characters.`;
      else if (field.maxBytes && new TextEncoder().encode(text).length > field.maxBytes) errors[field.name] = `Maximum ${field.maxBytes} UTF-8 bytes.`;
      else output[field.name] = text;
    }
  }
  if (Object.keys(errors).length) throw new ValidationError(errors);
  if (!Object.keys(output).length) throw new ValidationError({ form: 'No editable fields supplied.' });
  return output;
}

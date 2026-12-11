
import "dotenv/config";

import express from "express";
import cors from "cors";
import mysql from "mysql2/promise";
import { createHmac, timingSafeEqual } from "node:crypto";

const app = express();

app.disable("x-powered-by");

const allowedOrigins = (
  process.env.CORS_ORIGINS ||
  "http://localhost:3000,http://127.0.0.1:3000,http://localhost:5500,https://brightfield-academy-compass.lovable.app"
).split(",").map(origin => origin.trim());

app.use(cors({
  origin(origin, callback) {
    if (!origin || allowedOrigins.includes(origin)) {
      return callback(null, true);
    }
    callback(new Error("Origin not allowed"));
  },
  methods: ["GET", "POST", "PUT", "PATCH", "DELETE"],
  allowedHeaders: ["Content-Type", "Authorization"]
}));

app.use(express.json({ limit: "100kb" }));

// AUTHENTICATION
const AUTH_TOKEN_TTL_SECONDS = 8 * 60 * 60;
const authSecret = process.env.JWT_SECRET || "";
const adminUsername = process.env.ADMIN_USERNAME || "";
const adminPassword = process.env.ADMIN_PASSWORD || "";

function safeEqual(left, right) {
  const a = Buffer.from(String(left));
  const b = Buffer.from(String(right));
  return a.length === b.length && timingSafeEqual(a, b);
}

function signAuthToken(payload) {
  const header = Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })).toString("base64url");
  const body = Buffer.from(JSON.stringify(payload)).toString("base64url");
  const unsigned = header + "." + body;
  const signature = createHmac("sha256", authSecret).update(unsigned).digest("base64url");
  return unsigned + "." + signature;
}

function verifyAuthToken(token) {
  if (!authSecret || typeof token !== "string") return null;
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  const unsigned = parts[0] + "." + parts[1];
  const expected = createHmac("sha256", authSecret).update(unsigned).digest();
  let supplied;
  try { supplied = Buffer.from(parts[2], "base64url"); } catch { return null; }
  if (expected.length !== supplied.length || !timingSafeEqual(expected, supplied)) return null;
  try {
    const payload = JSON.parse(Buffer.from(parts[1], "base64url").toString("utf8"));
    if (!payload.sub || !Number.isFinite(payload.exp) || payload.exp <= Math.floor(Date.now() / 1000)) return null;
    return payload;
  } catch { return null; }
}

app.post("/api/auth/login", (req, res) => {
  if (!adminUsername || !adminPassword || authSecret.length < 32) {
    return res.status(503).json({ message: "Authentication is not configured on the server." });
  }
  const { username, password } = req.body || {};
  if (!safeEqual(username || "", adminUsername) || !safeEqual(password || "", adminPassword)) {
    return res.status(401).json({ message: "Incorrect username or password." });
  }
  const now = Math.floor(Date.now() / 1000);
  const token = signAuthToken({ sub: adminUsername, role: "admin", iat: now, exp: now + AUTH_TOKEN_TTL_SECONDS });
  res.json({ token, expiresIn: AUTH_TOKEN_TTL_SECONDS, user: { username: adminUsername, role: "admin" } });
});

function requireAuth(req, res, next) {
  const authorization = req.headers.authorization || "";
  const token = authorization.startsWith("Bearer ") ? authorization.slice(7) : "";
  const user = verifyAuthToken(token);
  if (!user) return res.status(401).json({ message: "Authentication required. Please sign in again." });
  req.user = user;
  next();
}

// All API endpoints except the login endpoint require a valid signed token.
app.use("/api", (req, res, next) => {
  if (req.path === "/auth/login" && req.method === "POST") return next();
  return requireAuth(req, res, next);
});


// DATABASE CONNECTION
const pool = mysql.createPool({
  host: process.env.DB_HOST,
  port: Number(process.env.DB_PORT || 4000),
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,
  ssl: {
    minVersion: "TLSv1.2"
  },
  waitForConnections: true,
  connectionLimit: 10,
  dateStrings: true,
  enableKeepAlive: true
});

// SHARED VALIDATION FUNCTIONS
const isPositiveInteger = value =>
  Number.isInteger(Number(value)) && Number(value) > 0;

const isValidDate = value => {
  if (typeof value !== "string" ||
      !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }

  const date = new Date(value + "T00:00:00.000Z");

  return !Number.isNaN(date.getTime()) &&
    date.toISOString().slice(0, 10) === value;
};

const isText = (value, maxLength) =>
  typeof value === "string" &&
  value.trim().length > 0 &&
  value.trim().length <= maxLength;

const isValidAmount = value =>
  value !== null &&
  value !== undefined &&
  value !== "" &&
  Number.isFinite(Number(value)) &&
  Number(value) >= 0;

// HOME
app.get("/", (req, res) => {
  res.send("Brightfield Academy API is running");
});

// DATABASE CHECK
app.get("/api/db-check", async (req, res) => {
  try {
    const [tables] = await pool.query("SHOW TABLES");

    res.json({
      success: true,
      message: "Database connected successfully",
      tables
    });
  } catch (error) {
    console.error("Database error:", error.message);

    res.status(500).json({
      success: false,
      message: "Database connection failed"
    });
  }
});

// ================= CLASSES CRUD =================

// GET ALL CLASSES
app.get("/api/classes", async (req, res) => {
  try {
    const [rows] = await pool.execute(`
      SELECT class_id, class_name, grade_level, room
      FROM class
      ORDER BY class_id DESC
    `);

    res.json({
      success: true,
      count: rows.length,
      data: rows
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({
      success: false,
      message: "Could not retrieve classes"
    });
  }
});

// ADD CLASS
app.post("/api/classes", async (req, res) => {
  try {
    const { class_name, grade_level, room } = req.body;

    if (
      !isText(class_name, 50) ||
      !isText(grade_level, 20) ||
      (room != null && room !== "" && !isText(room, 20))
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid class data"
      });
    }

    const [result] = await pool.execute(
      `INSERT INTO class
       (class_name, grade_level, room)
       VALUES (?, ?, ?)`,
      [
        class_name.trim(),
        grade_level.trim(),
        room?.trim() || null
      ]
    );

    res.status(201).json({
      success: true,
      message: "Class added successfully",
      data: {
        class_id: result.insertId,
        class_name: class_name.trim(),
        grade_level: grade_level.trim(),
        room: room?.trim() || null
      }
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({
      success: false,
      message: "Could not add class"
    });
  }
});

// UPDATE CLASS
app.put("/api/classes/:id", async (req, res) => {
  try {
    const id = Number(req.params.id);

    if (!isPositiveInteger(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid class ID"
      });
    }

    const [existing] = await pool.execute(
      "SELECT class_id FROM class WHERE class_id = ?",
      [id]
    );

    if (!existing.length) {
      return res.status(404).json({
        success: false,
        message: "Class not found"
      });
    }

    const { class_name, grade_level, room } = req.body;

    if (
      !isText(class_name, 50) ||
      !isText(grade_level, 20) ||
      (room != null && room !== "" && !isText(room, 20))
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid class data"
      });
    }

    await pool.execute(
      `UPDATE class
       SET class_name = ?, grade_level = ?, room = ?
       WHERE class_id = ?`,
      [
        class_name.trim(),
        grade_level.trim(),
        room?.trim() || null,
        id
      ]
    );

    res.json({
      success: true,
      message: "Class updated successfully"
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({
      success: false,
      message: "Could not update class"
    });
  }
});

// DELETE CLASS
app.delete("/api/classes/:id", async (req, res) => {
  try {
    const id = Number(req.params.id);

    if (!isPositiveInteger(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid class ID"
      });
    }

    const [result] = await pool.execute(
      "DELETE FROM class WHERE class_id = ?",
      [id]
    );

    if (!result.affectedRows) {
      return res.status(404).json({
        success: false,
        message: "Class not found"
      });
    }

    res.json({
      success: true,
      message: "Class deleted successfully"
    });
  } catch (error) {
    if (error.code === "ER_ROW_IS_REFERENCED_2") {
      return res.status(409).json({
        success: false,
        message: "Cannot delete class because related records exist"
      });
    }

    console.error(error);
    res.status(500).json({
      success: false,
      message: "Could not delete class"
    });
  }
});

// ==========================================
// ADMISSIONS
// ==========================================

// GET ALL ADMISSIONS
app.get("/api/admissions", async (req, res, next) => {
  try {
    const [rows] = await pool.execute(
      "SELECT * FROM admission ORDER BY admission_id DESC"
    );

    res.json({
      success: true,
      count: rows.length,
      data: rows
    });
  } catch (error) {
    next(error);
  }
});


// GET ADMISSION BY ID
app.get("/api/admissions/:id", async (req, res, next) => {
  try {
    const id = Number(req.params.id);

    if (!isPositiveInteger(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid admission ID"
      });
    }

    const [rows] = await pool.execute(
      "SELECT * FROM admission WHERE admission_id = ?",
      [id]
    );

    if (rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Admission not found"
      });
    }

    res.json({
      success: true,
      data: rows[0]
    });
  } catch (error) {
    next(error);
  }
});


// CREATE ADMISSION
app.post("/api/admissions", async (req, res, next) => {
  try {
    const {
      applicant_first_name,
      applicant_last_name,
      date_of_birth,
      gender,
      address,
      phone,
      application_date,
      status
    } = req.body;

    if (
      !isText(applicant_first_name, 50) ||
      !isText(applicant_last_name, 50) ||
      !isValidDate(date_of_birth) ||
      !["Male", "Female"].includes(gender) ||
      !isValidDate(application_date) ||
      (address != null && !isText(address, 255)) ||
      (phone != null && !isText(phone, 20)) ||
      (status != null &&
        !["Pending", "Approved", "Rejected"].includes(status))
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid admission data"
      });
    }

    const [result] = await pool.execute(
      `INSERT INTO admission
      (applicant_first_name, applicant_last_name, date_of_birth,
       gender, address, phone, application_date, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        applicant_first_name.trim(),
        applicant_last_name.trim(),
        date_of_birth,
        gender,
        address || null,
        phone || null,
        application_date,
        status || "Pending"
      ]
    );

    res.status(201).json({
      success: true,
      message: "Admission created successfully",
      admission_id: result.insertId
    });
  } catch (error) {
    next(error);
  }
});


// UPDATE ADMISSION
app.put("/api/admissions/:id", async (req, res, next) => {
  try {
    const id = Number(req.params.id);

    if (!isPositiveInteger(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid admission ID"
      });
    }

    const [existing] = await pool.execute(
      "SELECT admission_id FROM admission WHERE admission_id = ?",
      [id]
    );

    if (existing.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Admission not found"
      });
    }

    const {
      applicant_first_name,
      applicant_last_name,
      date_of_birth,
      gender,
      address,
      phone,
      application_date,
      status
    } = req.body;

    if (
      !isText(applicant_first_name, 50) ||
      !isText(applicant_last_name, 50) ||
      !isValidDate(date_of_birth) ||
      !["Male", "Female"].includes(gender) ||
      !isValidDate(application_date) ||
      (address != null && !isText(address, 255)) ||
      (phone != null && !isText(phone, 20)) ||
      !["Pending", "Approved", "Rejected"].includes(status)
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid admission data"
      });
    }

    await pool.execute(
      `UPDATE admission SET
       applicant_first_name = ?,
       applicant_last_name = ?,
       date_of_birth = ?,
       gender = ?,
       address = ?,
       phone = ?,
       application_date = ?,
       status = ?
       WHERE admission_id = ?`,
      [
        applicant_first_name.trim(),
        applicant_last_name.trim(),
        date_of_birth,
        gender,
        address || null,
        phone || null,
        application_date,
        status,
        id
      ]
    );

    res.json({
      success: true,
      message: "Admission updated successfully"
    });
  } catch (error) {
    next(error);
  }
});


// DELETE ADMISSION
app.delete("/api/admissions/:id", async (req, res, next) => {
  try {
    const id = Number(req.params.id);

    if (!isPositiveInteger(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid admission ID"
      });
    }

    const [existing] = await pool.execute(
      "SELECT admission_id FROM admission WHERE admission_id = ?",
      [id]
    );

    if (existing.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Admission not found"
      });
    }

    await pool.execute(
      "DELETE FROM admission WHERE admission_id = ?",
      [id]
    );

    res.json({
      success: true,
      message: "Admission deleted successfully"
    });
  } catch (error) {
    next(error);
  }
});


// ==========================================
// STUDENTS
// ==========================================

// GET ALL STUDENTS
app.get("/api/students", async (req, res, next) => {
  try {
    const [rows] = await pool.execute(
      `SELECT
        s.*,
        c.class_name,
        c.grade_level
       FROM student s
       INNER JOIN class c ON s.class_id = c.class_id
       ORDER BY s.student_id DESC`
    );

    res.json({
      success: true,
      count: rows.length,
      data: rows
    });
  } catch (error) {
    next(error);
  }
});


// GET STUDENT BY ID
app.get("/api/students/:id", async (req, res, next) => {
  try {
    const id = Number(req.params.id);

    if (!isPositiveInteger(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid student ID"
      });
    }

    const [rows] = await pool.execute(
      `SELECT
        s.*,
        c.class_name,
        c.grade_level
       FROM student s
       INNER JOIN class c ON s.class_id = c.class_id
       WHERE s.student_id = ?`,
      [id]
    );

    if (rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Student not found"
      });
    }

    res.json({
      success: true,
      data: rows[0]
    });
  } catch (error) {
    next(error);
  }
});


// CREATE STUDENT
app.post("/api/students", async (req, res, next) => {
  try {
    const {
      first_name,
      last_name,
      date_of_birth,
      phone,
      gender,
      admission_date,
      address,
      class_id,
      admission_id
    } = req.body;

    if (
      !isText(first_name, 50) ||
      !isText(last_name, 50) ||
      !isValidDate(date_of_birth) ||
      !["Male", "Female"].includes(gender) ||
      !isValidDate(admission_date) ||
      !isPositiveInteger(class_id) ||
      !isPositiveInteger(admission_id) ||
      (phone != null && !isText(phone, 20)) ||
      (address != null && !isText(address, 255))
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid student data"
      });
    }

    const [classes] = await pool.execute(
      "SELECT class_id FROM class WHERE class_id = ?",
      [class_id]
    );

    if (classes.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Class not found"
      });
    }

    const [admissions] = await pool.execute(
      "SELECT admission_id FROM admission WHERE admission_id = ?",
      [admission_id]
    );

    if (admissions.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Admission not found"
      });
    }

    const [usedAdmission] = await pool.execute(
      "SELECT student_id FROM student WHERE admission_id = ?",
      [admission_id]
    );

    if (usedAdmission.length > 0) {
      return res.status(409).json({
        success: false,
        message: "This admission is already linked to a student"
      });
    }

    const [result] = await pool.execute(
      `INSERT INTO student
      (first_name, last_name, date_of_birth, phone, gender,
       admission_date, address, class_id, admission_id)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        first_name.trim(),
        last_name.trim(),
        date_of_birth,
        phone || null,
        gender,
        admission_date,
        address || null,
        class_id,
        admission_id
      ]
    );

    res.status(201).json({
      success: true,
      message: "Student created successfully",
      student_id: result.insertId
    });
  } catch (error) {
    next(error);
  }
});


// UPDATE STUDENT
app.put("/api/students/:id", async (req, res, next) => {
  try {
    const id = Number(req.params.id);

    if (!isPositiveInteger(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid student ID"
      });
    }

    const [existing] = await pool.execute(
      "SELECT student_id FROM student WHERE student_id = ?",
      [id]
    );

    if (existing.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Student not found"
      });
    }

    const {
      first_name,
      last_name,
      date_of_birth,
      phone,
      gender,
      admission_date,
      address,
      class_id,
      admission_id
    } = req.body;

    if (
      !isText(first_name, 50) ||
      !isText(last_name, 50) ||
      !isValidDate(date_of_birth) ||
      !["Male", "Female"].includes(gender) ||
      !isValidDate(admission_date) ||
      !isPositiveInteger(class_id) ||
      !isPositiveInteger(admission_id) ||
      (phone != null && !isText(phone, 20)) ||
      (address != null && !isText(address, 255))
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid student data"
      });
    }

    const [classes] = await pool.execute(
      "SELECT class_id FROM class WHERE class_id = ?",
      [class_id]
    );

    if (classes.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Class not found"
      });
    }

    const [admissions] = await pool.execute(
      "SELECT admission_id FROM admission WHERE admission_id = ?",
      [admission_id]
    );

    if (admissions.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Admission not found"
      });
    }

    const [usedAdmission] = await pool.execute(
      `SELECT student_id FROM student
       WHERE admission_id = ? AND student_id != ?`,
      [admission_id, id]
    );

    if (usedAdmission.length > 0) {
      return res.status(409).json({
        success: false,
        message: "This admission is already linked to another student"
      });
    }

    await pool.execute(
      `UPDATE student SET
       first_name = ?,
       last_name = ?,
       date_of_birth = ?,
       phone = ?,
       gender = ?,
       admission_date = ?,
       address = ?,
       class_id = ?,
       admission_id = ?
       WHERE student_id = ?`,
      [
        first_name.trim(),
        last_name.trim(),
        date_of_birth,
        phone || null,
        gender,
        admission_date,
        address || null,
        class_id,
        admission_id,
        id
      ]
    );

    res.json({
      success: true,
      message: "Student updated successfully"
    });
  } catch (error) {
    next(error);
  }
});


// DELETE STUDENT
app.delete("/api/students/:id", async (req, res, next) => {
  try {
    const id = Number(req.params.id);

    if (!isPositiveInteger(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid student ID"
      });
    }

    const [existing] = await pool.execute(
      "SELECT student_id FROM student WHERE student_id = ?",
      [id]
    );

    if (existing.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Student not found"
      });
    }

    await pool.execute(
      "DELETE FROM student WHERE student_id = ?",
      [id]
    );

    res.json({
      success: true,
      message: "Student deleted successfully"
    });
  } catch (error) {
    next(error);
  }
});


/* ==========================================
   TEACHERS CRUD
========================================== */

// GET ALL TEACHERS
app.get("/api/teachers", async (req, res, next) => {
  try {
    const [rows] = await pool.execute(
      "SELECT * FROM teacher ORDER BY teacher_id DESC"
    );

    res.json({
      success: true,
      count: rows.length,
      data: rows
    });
  } catch (error) {
    next(error);
  }
});

// GET TEACHER BY ID
app.get("/api/teachers/:id", async (req, res, next) => {
  try {
    const id = Number(req.params.id);

    if (!isPositiveInteger(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid teacher ID"
      });
    }

    const [rows] = await pool.execute(
      "SELECT * FROM teacher WHERE teacher_id = ?",
      [id]
    );

    if (!rows.length) {
      return res.status(404).json({
        success: false,
        message: "Teacher not found"
      });
    }

    res.json({ success: true, data: rows[0] });
  } catch (error) {
    next(error);
  }
});

// CREATE TEACHER
app.post("/api/teachers", async (req, res, next) => {
  try {
    const {
      first_name,
      last_name,
      email,
      specialization,
      phone,
      hire_date
    } = req.body;

    if (
      !isText(first_name, 50) ||
      !isText(last_name, 50) ||
      !isText(email, 100) ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
      !isValidDate(hire_date) ||
      (specialization != null &&
        specialization !== "" &&
        !isText(specialization, 100)) ||
      (phone != null && phone !== "" && !isText(phone, 20))
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid teacher data"
      });
    }

    const [result] = await pool.execute(
      `INSERT INTO teacher
       (first_name, last_name, email, specialization, phone, hire_date)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [
        first_name.trim(),
        last_name.trim(),
        email.trim(),
        specialization || null,
        phone || null,
        hire_date
      ]
    );

    res.status(201).json({
      success: true,
      message: "Teacher added successfully",
      teacher_id: result.insertId
    });
  } catch (error) {
    if (error.code === "ER_DUP_ENTRY") {
      return res.status(409).json({
        success: false,
        message: "Teacher email already exists"
      });
    }
    next(error);
  }
});

// UPDATE TEACHER
app.put("/api/teachers/:id", async (req, res, next) => {
  try {
    const id = Number(req.params.id);

    if (!isPositiveInteger(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid teacher ID"
      });
    }

    const [existing] = await pool.execute(
      "SELECT teacher_id FROM teacher WHERE teacher_id = ?",
      [id]
    );

    if (!existing.length) {
      return res.status(404).json({
        success: false,
        message: "Teacher not found"
      });
    }

    const {
      first_name,
      last_name,
      email,
      specialization,
      phone,
      hire_date
    } = req.body;

    if (
      !isText(first_name, 50) ||
      !isText(last_name, 50) ||
      !isText(email, 100) ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
      !isValidDate(hire_date) ||
      (specialization != null &&
        specialization !== "" &&
        !isText(specialization, 100)) ||
      (phone != null && phone !== "" && !isText(phone, 20))
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid teacher data"
      });
    }

    await pool.execute(
      `UPDATE teacher SET
       first_name = ?,
       last_name = ?,
       email = ?,
       specialization = ?,
       phone = ?,
       hire_date = ?
       WHERE teacher_id = ?`,
      [
        first_name.trim(),
        last_name.trim(),
        email.trim(),
        specialization || null,
        phone || null,
        hire_date,
        id
      ]
    );

    res.json({
      success: true,
      message: "Teacher updated successfully"
    });
  } catch (error) {
    if (error.code === "ER_DUP_ENTRY") {
      return res.status(409).json({
        success: false,
        message: "Teacher email already exists"
      });
    }
    next(error);
  }
});

// DELETE TEACHER
app.delete("/api/teachers/:id", async (req, res, next) => {
  try {
    const id = Number(req.params.id);

    if (!isPositiveInteger(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid teacher ID"
      });
    }

    const [result] = await pool.execute(
      "DELETE FROM teacher WHERE teacher_id = ?",
      [id]
    );

    if (!result.affectedRows) {
      return res.status(404).json({
        success: false,
        message: "Teacher not found"
      });
    }

    res.json({
      success: true,
      message: "Teacher deleted successfully"
    });
  } catch (error) {
    if (error.code === "ER_ROW_IS_REFERENCED_2") {
      return res.status(409).json({
        success: false,
        message: "Teacher has related records"
      });
    }
    next(error);
  }
});


/* ==========================================
   SUBJECTS CRUD
========================================== */

// GET ALL SUBJECTS
app.get("/api/subjects", async (req, res, next) => {
  try {
    const [rows] = await pool.execute(
      "SELECT * FROM subject ORDER BY subject_id DESC"
    );

    res.json({
      success: true,
      count: rows.length,
      data: rows
    });
  } catch (error) {
    next(error);
  }
});

// GET SUBJECT BY ID
app.get("/api/subjects/:id", async (req, res, next) => {
  try {
    const id = Number(req.params.id);

    if (!isPositiveInteger(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid subject ID"
      });
    }

    const [rows] = await pool.execute(
      "SELECT * FROM subject WHERE subject_id = ?",
      [id]
    );

    if (!rows.length) {
      return res.status(404).json({
        success: false,
        message: "Subject not found"
      });
    }

    res.json({ success: true, data: rows[0] });
  } catch (error) {
    next(error);
  }
});

// CREATE SUBJECT
app.post("/api/subjects", async (req, res, next) => {
  try {
    const { subject_name, description } = req.body;

    if (
      !isText(subject_name, 100) ||
      (description != null && typeof description !== "string")
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid subject data"
      });
    }

    const [result] = await pool.execute(
      `INSERT INTO subject (subject_name, description)
       VALUES (?, ?)`,
      [subject_name.trim(), description || null]
    );

    res.status(201).json({
      success: true,
      message: "Subject added successfully",
      subject_id: result.insertId
    });
  } catch (error) {
    next(error);
  }
});

// UPDATE SUBJECT
app.put("/api/subjects/:id", async (req, res, next) => {
  try {
    const id = Number(req.params.id);

    if (!isPositiveInteger(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid subject ID"
      });
    }

    const [existing] = await pool.execute(
      "SELECT subject_id FROM subject WHERE subject_id = ?",
      [id]
    );

    if (!existing.length) {
      return res.status(404).json({
        success: false,
        message: "Subject not found"
      });
    }

    const { subject_name, description } = req.body;

    if (
      !isText(subject_name, 100) ||
      (description != null && typeof description !== "string")
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid subject data"
      });
    }

    await pool.execute(
      `UPDATE subject
       SET subject_name = ?, description = ?
       WHERE subject_id = ?`,
      [subject_name.trim(), description || null, id]
    );

    res.json({
      success: true,
      message: "Subject updated successfully"
    });
  } catch (error) {
    next(error);
  }
});

// DELETE SUBJECT
app.delete("/api/subjects/:id", async (req, res, next) => {
  try {
    const id = Number(req.params.id);

    if (!isPositiveInteger(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid subject ID"
      });
    }

    const [result] = await pool.execute(
      "DELETE FROM subject WHERE subject_id = ?",
      [id]
    );

    if (!result.affectedRows) {
      return res.status(404).json({
        success: false,
        message: "Subject not found"
      });
    }

    res.json({
      success: true,
      message: "Subject deleted successfully"
    });
  } catch (error) {
    if (error.code === "ER_ROW_IS_REFERENCED_2") {
      return res.status(409).json({
        success: false,
        message: "Subject has related records"
      });
    }
    next(error);
  }
});


/* ==========================================
   CLASS SUBJECTS CRUD
========================================== */

// GET ALL CLASS SUBJECTS
app.get("/api/class-subjects", async (req, res, next) => {
  try {
    const [rows] = await pool.execute(
      `SELECT
        cs.class_subject_id,
        cs.class_id,
        c.class_name,
        cs.subject_id,
        s.subject_name,
        cs.teacher_id,
        CONCAT(t.first_name, ' ', t.last_name) AS teacher_name
       FROM class_subject cs
       INNER JOIN class c ON cs.class_id = c.class_id
       INNER JOIN subject s ON cs.subject_id = s.subject_id
       INNER JOIN teacher t ON cs.teacher_id = t.teacher_id
       ORDER BY cs.class_subject_id DESC`
    );

    res.json({
      success: true,
      count: rows.length,
      data: rows
    });
  } catch (error) {
    next(error);
  }
});

// GET CLASS SUBJECT BY ID
app.get("/api/class-subjects/:id", async (req, res, next) => {
  try {
    const id = Number(req.params.id);

    if (!isPositiveInteger(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid class subject ID"
      });
    }

    const [rows] = await pool.execute(
      "SELECT * FROM class_subject WHERE class_subject_id = ?",
      [id]
    );

    if (!rows.length) {
      return res.status(404).json({
        success: false,
        message: "Class subject not found"
      });
    }

    res.json({ success: true, data: rows[0] });
  } catch (error) {
    next(error);
  }
});

// CREATE CLASS SUBJECT
app.post("/api/class-subjects", async (req, res, next) => {
  try {
    const { class_id, subject_id, teacher_id } = req.body;

    if (
      !isPositiveInteger(class_id) ||
      !isPositiveInteger(subject_id) ||
      !isPositiveInteger(teacher_id)
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid class subject data"
      });
    }

    const [classes] = await pool.execute(
      "SELECT class_id FROM class WHERE class_id = ?",
      [class_id]
    );

    const [subjects] = await pool.execute(
      "SELECT subject_id FROM subject WHERE subject_id = ?",
      [subject_id]
    );

    const [teachers] = await pool.execute(
      "SELECT teacher_id FROM teacher WHERE teacher_id = ?",
      [teacher_id]
    );

    if (!classes.length || !subjects.length || !teachers.length) {
      return res.status(400).json({
        success: false,
        message: "Class, subject, or teacher does not exist"
      });
    }

    const [result] = await pool.execute(
      `INSERT INTO class_subject
       (class_id, subject_id, teacher_id)
       VALUES (?, ?, ?)`,
      [class_id, subject_id, teacher_id]
    );

    res.status(201).json({
      success: true,
      message: "Class subject added successfully",
      class_subject_id: result.insertId
    });
  } catch (error) {
    next(error);
  }
});

// UPDATE CLASS SUBJECT
app.put("/api/class-subjects/:id", async (req, res, next) => {
  try {
    const id = Number(req.params.id);

    if (!isPositiveInteger(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid class subject ID"
      });
    }

    const [existing] = await pool.execute(
      "SELECT class_subject_id FROM class_subject WHERE class_subject_id = ?",
      [id]
    );

    if (!existing.length) {
      return res.status(404).json({
        success: false,
        message: "Class subject not found"
      });
    }

    const { class_id, subject_id, teacher_id } = req.body;

    if (
      !isPositiveInteger(class_id) ||
      !isPositiveInteger(subject_id) ||
      !isPositiveInteger(teacher_id)
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid class subject data"
      });
    }

    const [classes] = await pool.execute(
      "SELECT class_id FROM class WHERE class_id = ?",
      [class_id]
    );

    const [subjects] = await pool.execute(
      "SELECT subject_id FROM subject WHERE subject_id = ?",
      [subject_id]
    );

    const [teachers] = await pool.execute(
      "SELECT teacher_id FROM teacher WHERE teacher_id = ?",
      [teacher_id]
    );

    if (!classes.length || !subjects.length || !teachers.length) {
      return res.status(400).json({
        success: false,
        message: "Class, subject, or teacher does not exist"
      });
    }

    await pool.execute(
      `UPDATE class_subject
       SET class_id = ?, subject_id = ?, teacher_id = ?
       WHERE class_subject_id = ?`,
      [class_id, subject_id, teacher_id, id]
    );

    res.json({
      success: true,
      message: "Class subject updated successfully"
    });
  } catch (error) {
    next(error);
  }
});

// DELETE CLASS SUBJECT
app.delete("/api/class-subjects/:id", async (req, res, next) => {
  try {
    const id = Number(req.params.id);

    if (!isPositiveInteger(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid class subject ID"
      });
    }

    const [result] = await pool.execute(
      "DELETE FROM class_subject WHERE class_subject_id = ?",
      [id]
    );

    if (!result.affectedRows) {
      return res.status(404).json({
        success: false,
        message: "Class subject not found"
      });
    }

    res.json({
      success: true,
      message: "Class subject deleted successfully"
    });
  } catch (error) {
    if (error.code === "ER_ROW_IS_REFERENCED_2") {
      return res.status(409).json({
        success: false,
        message: "Class subject has related records"
      });
    }
    next(error);
  }
});


// ==============================
// ATTENDANCE
// ==============================

app.get("/api/attendance", async (req, res, next) => {
  try {
    const [rows] = await pool.query(
      `SELECT * FROM attendance ORDER BY attendance_id DESC`
    );
    res.json(rows);
  } catch (error) {
    next(error);
  }
});

app.get("/api/attendance/:id", async (req, res, next) => {
  try {
    const [rows] = await pool.query(
      `SELECT * FROM attendance WHERE attendance_id = ?`,
      [req.params.id]
    );

    if (rows.length === 0) {
      return res.status(404).json({ message: "Attendance record not found" });
    }

    res.json(rows[0]);
  } catch (error) {
    next(error);
  }
});

app.post("/api/attendance", async (req, res, next) => {
  try {
    const { attendance_date, status, student_id, class_id, teacher_id } = req.body;

    if (
      !isValidDate(attendance_date) ||
      !isText(status, 20) ||
      !isPositiveInteger(student_id) ||
      !isPositiveInteger(class_id) ||
      !isPositiveInteger(teacher_id)
    ) {
      return res.status(400).json({ message: "Invalid attendance data" });
    }

    const [student] = await pool.query(
      "SELECT student_id FROM student WHERE student_id = ?",
      [student_id]
    );
    const [classRow] = await pool.query(
      "SELECT class_id FROM class WHERE class_id = ?",
      [class_id]
    );
    const [teacher] = await pool.query(
      "SELECT teacher_id FROM teacher WHERE teacher_id = ?",
      [teacher_id]
    );

    if (!student.length || !classRow.length || !teacher.length) {
      return res.status(400).json({ message: "Invalid student, class or teacher ID" });
    }

    const [result] = await pool.query(
      `INSERT INTO attendance
       (attendance_date, status, student_id, class_id, teacher_id)
       VALUES (?, ?, ?, ?, ?)`,
      [attendance_date, status.trim(), student_id, class_id, teacher_id]
    );

    res.status(201).json({
      message: "Attendance record created successfully",
      attendance_id: result.insertId
    });
  } catch (error) {
    next(error);
  }
});

app.put("/api/attendance/:id", async (req, res, next) => {
  try {
    const { attendance_date, status, student_id, class_id, teacher_id } = req.body;

    if (
      !isValidDate(attendance_date) ||
      !isText(status, 20) ||
      !isPositiveInteger(student_id) ||
      !isPositiveInteger(class_id) ||
      !isPositiveInteger(teacher_id)
    ) {
      return res.status(400).json({ message: "Invalid attendance data" });
    }

    const [result] = await pool.query(
      `UPDATE attendance
       SET attendance_date = ?, status = ?, student_id = ?, class_id = ?, teacher_id = ?
       WHERE attendance_id = ?`,
      [attendance_date, status.trim(), student_id, class_id, teacher_id, req.params.id]
    );

    if (result.affectedRows === 0) {
      return res.status(404).json({ message: "Attendance record not found" });
    }

    res.json({ message: "Attendance record updated successfully" });
  } catch (error) {
    next(error);
  }
});

app.delete("/api/attendance/:id", async (req, res, next) => {
  try {
    const [result] = await pool.query(
      "DELETE FROM attendance WHERE attendance_id = ?",
      [req.params.id]
    );

    if (result.affectedRows === 0) {
      return res.status(404).json({ message: "Attendance record not found" });
    }

    res.json({ message: "Attendance record deleted successfully" });
  } catch (error) {
    next(error);
  }
});


// ==============================
// EXAMS
// ==============================

app.get("/api/exams", async (req, res, next) => {
  try {
    const [rows] = await pool.query(
      `SELECT e.*, cs.class_id, cs.subject_id, cs.teacher_id
       FROM exam e
       JOIN class_subject cs ON e.class_subject_id = cs.class_subject_id
       ORDER BY e.exam_id DESC`
    );
    res.json(rows);
  } catch (error) {
    next(error);
  }
});

app.get("/api/exams/:id", async (req, res, next) => {
  try {
    const [rows] = await pool.query(
      "SELECT * FROM exam WHERE exam_id = ?",
      [req.params.id]
    );

    if (rows.length === 0) {
      return res.status(404).json({ message: "Exam not found" });
    }

    res.json(rows[0]);
  } catch (error) {
    next(error);
  }
});

app.post("/api/exams", async (req, res, next) => {
  try {
    const { exam_name, exam_date, max_score, class_subject_id } = req.body;

    if (
      !isText(exam_name, 100) ||
      !isValidDate(exam_date) ||
      !isValidAmount(max_score) ||
      Number(max_score) <= 0 ||
      Number(max_score) > 9999.99 ||
      !isPositiveInteger(class_subject_id)
    ) {
      return res.status(400).json({ message: "Invalid exam data" });
    }

    const [classSubject] = await pool.query(
      "SELECT class_subject_id FROM class_subject WHERE class_subject_id = ?",
      [class_subject_id]
    );

    if (!classSubject.length) {
      return res.status(400).json({ message: "Invalid class_subject_id" });
    }

    const [result] = await pool.query(
      `INSERT INTO exam (exam_name, exam_date, max_score, class_subject_id)
       VALUES (?, ?, ?, ?)`,
      [exam_name.trim(), exam_date, max_score, class_subject_id]
    );

    res.status(201).json({
      message: "Exam created successfully",
      exam_id: result.insertId
    });
  } catch (error) {
    next(error);
  }
});

app.put("/api/exams/:id", async (req, res, next) => {
  try {
    const { exam_name, exam_date, max_score, class_subject_id } = req.body;

    if (
      !isText(exam_name, 100) ||
      !isValidDate(exam_date) ||
      !isValidAmount(max_score) ||
      Number(max_score) <= 0 ||
      Number(max_score) > 9999.99 ||
      !isPositiveInteger(class_subject_id)
    ) {
      return res.status(400).json({ message: "Invalid exam data" });
    }

    const [result] = await pool.query(
      `UPDATE exam
       SET exam_name = ?, exam_date = ?, max_score = ?, class_subject_id = ?
       WHERE exam_id = ?`,
      [exam_name.trim(), exam_date, max_score, class_subject_id, req.params.id]
    );

    if (result.affectedRows === 0) {
      return res.status(404).json({ message: "Exam not found" });
    }

    res.json({ message: "Exam updated successfully" });
  } catch (error) {
    next(error);
  }
});

app.delete("/api/exams/:id", async (req, res, next) => {
  try {
    const [result] = await pool.query(
      "DELETE FROM exam WHERE exam_id = ?",
      [req.params.id]
    );

    if (result.affectedRows === 0) {
      return res.status(404).json({ message: "Exam not found" });
    }

    res.json({ message: "Exam deleted successfully" });
  } catch (error) {
    next(error);
  }
});


// ==============================
// GRADES
// ==============================

app.get("/api/grades", async (req, res, next) => {
  try {
    const [rows] = await pool.query(
      `SELECT g.*, s.first_name, s.last_name, e.exam_name, e.max_score
       FROM grade g
       JOIN student s ON g.student_id = s.student_id
       JOIN exam e ON g.exam_id = e.exam_id
       ORDER BY g.grade_id DESC`
    );
    res.json(rows);
  } catch (error) {
    next(error);
  }
});

app.get("/api/grades/:id", async (req, res, next) => {
  try {
    const [rows] = await pool.query(
      "SELECT * FROM grade WHERE grade_id = ?",
      [req.params.id]
    );

    if (rows.length === 0) {
      return res.status(404).json({ message: "Grade not found" });
    }

    res.json(rows[0]);
  } catch (error) {
    next(error);
  }
});

app.post("/api/grades", async (req, res, next) => {
  try {
    const { exam_id, score, student_id } = req.body;

    if (
      !isPositiveInteger(exam_id) ||
      !isPositiveInteger(student_id) ||
      !isValidAmount(score)
    ) {
      return res.status(400).json({ message: "Invalid grade data" });
    }

    const [exams] = await pool.query(
      "SELECT max_score FROM exam WHERE exam_id = ?",
      [exam_id]
    );

    const [students] = await pool.query(
      "SELECT student_id FROM student WHERE student_id = ?",
      [student_id]
    );

    if (!exams.length || !students.length) {
      return res.status(400).json({ message: "Invalid exam or student ID" });
    }

    if (Number(score) > Number(exams[0].max_score)) {
      return res.status(400).json({ message: "Score cannot exceed exam max_score" });
    }

    const [result] = await pool.query(
      "INSERT INTO grade (exam_id, score, student_id) VALUES (?, ?, ?)",
      [exam_id, score, student_id]
    );

    res.status(201).json({
      message: "Grade created successfully",
      grade_id: result.insertId
    });
  } catch (error) {
    next(error);
  }
});

app.put("/api/grades/:id", async (req, res, next) => {
  try {
    const { exam_id, score, student_id } = req.body;

    if (
      !isPositiveInteger(exam_id) ||
      !isPositiveInteger(student_id) ||
      !isValidAmount(score)
    ) {
      return res.status(400).json({ message: "Invalid grade data" });
    }

    const [exams] = await pool.query(
      "SELECT max_score FROM exam WHERE exam_id = ?",
      [exam_id]
    );

    const [students] = await pool.query(
      "SELECT student_id FROM student WHERE student_id = ?",
      [student_id]
    );

    if (!exams.length || !students.length) {
      return res.status(400).json({ message: "Invalid exam or student ID" });
    }

    if (Number(score) > Number(exams[0].max_score)) {
      return res.status(400).json({ message: "Score cannot exceed exam max_score" });
    }

    const [result] = await pool.query(
      `UPDATE grade SET exam_id = ?, score = ?, student_id = ?
       WHERE grade_id = ?`,
      [exam_id, score, student_id, req.params.id]
    );

    if (result.affectedRows === 0) {
      return res.status(404).json({ message: "Grade not found" });
    }

    res.json({ message: "Grade updated successfully" });
  } catch (error) {
    next(error);
  }
});

app.delete("/api/grades/:id", async (req, res, next) => {
  try {
    const [result] = await pool.query(
      "DELETE FROM grade WHERE grade_id = ?",
      [req.params.id]
    );

    if (result.affectedRows === 0) {
      return res.status(404).json({ message: "Grade not found" });
    }

    res.json({ message: "Grade deleted successfully" });
  } catch (error) {
    next(error);
  }
});


// ==============================
// FEES
// ==============================

app.get("/api/fees", async (req, res, next) => {
  try {
    const [rows] = await pool.query(
      `SELECT f.*, s.first_name, s.last_name
       FROM fee f
       JOIN student s ON f.student_id = s.student_id
       ORDER BY f.fee_id DESC`
    );
    res.json(rows);
  } catch (error) {
    next(error);
  }
});

app.get("/api/fees/:id", async (req, res, next) => {
  try {
    const [rows] = await pool.query(
      "SELECT * FROM fee WHERE fee_id = ?",
      [req.params.id]
    );

    if (rows.length === 0) {
      return res.status(404).json({ message: "Fee not found" });
    }

    res.json(rows[0]);
  } catch (error) {
    next(error);
  }
});

app.post("/api/fees", async (req, res, next) => {
  try {
    const { fee_type, amount, due_date, status, student_id } = req.body;

    if (
      !isText(fee_type, 50) ||
      !isValidAmount(amount) ||
      Number(amount) > 99999999.99 ||
      !isValidDate(due_date) ||
      !isText(status, 20) ||
      !isPositiveInteger(student_id)
    ) {
      return res.status(400).json({ message: "Invalid fee data" });
    }

    const [students] = await pool.query(
      "SELECT student_id FROM student WHERE student_id = ?",
      [student_id]
    );

    if (!students.length) {
      return res.status(400).json({ message: "Invalid student_id" });
    }

    const [result] = await pool.query(
      `INSERT INTO fee (fee_type, amount, due_date, status, student_id)
       VALUES (?, ?, ?, ?, ?)`,
      [fee_type.trim(), amount, due_date, status.trim(), student_id]
    );

    res.status(201).json({
      message: "Fee created successfully",
      fee_id: result.insertId
    });
  } catch (error) {
    next(error);
  }
});

app.put("/api/fees/:id", async (req, res, next) => {
  try {
    const { fee_type, amount, due_date, status, student_id } = req.body;

    if (
      !isText(fee_type, 50) ||
      !isValidAmount(amount) ||
      Number(amount) > 99999999.99 ||
      !isValidDate(due_date) ||
      !isText(status, 20) ||
      !isPositiveInteger(student_id)
    ) {
      return res.status(400).json({ message: "Invalid fee data" });
    }

    const [result] = await pool.query(
      `UPDATE fee
       SET fee_type = ?, amount = ?, due_date = ?, status = ?, student_id = ?
       WHERE fee_id = ?`,
      [fee_type.trim(), amount, due_date, status.trim(), student_id, req.params.id]
    );

    if (result.affectedRows === 0) {
      return res.status(404).json({ message: "Fee not found" });
    }

    res.json({ message: "Fee updated successfully" });
  } catch (error) {
    next(error);
  }
});

app.delete("/api/fees/:id", async (req, res, next) => {
  try {
    const [result] = await pool.query(
      "DELETE FROM fee WHERE fee_id = ?",
      [req.params.id]
    );

    if (result.affectedRows === 0) {
      return res.status(404).json({ message: "Fee not found" });
    }

    res.json({ message: "Fee deleted successfully" });
  } catch (error) {
    next(error);
  }
});


// ==============================
// PAYMENTS
// ==============================

app.get("/api/payments", async (req, res, next) => {
  try {
    const [rows] = await pool.query(
      `SELECT p.*, f.fee_type, f.student_id
       FROM payment p
       JOIN fee f ON p.fee_id = f.fee_id
       ORDER BY p.payment_id DESC`
    );
    res.json(rows);
  } catch (error) {
    next(error);
  }
});

app.get("/api/payments/:id", async (req, res, next) => {
  try {
    const [rows] = await pool.query(
      "SELECT * FROM payment WHERE payment_id = ?",
      [req.params.id]
    );

    if (rows.length === 0) {
      return res.status(404).json({ message: "Payment not found" });
    }

    res.json(rows[0]);
  } catch (error) {
    next(error);
  }
});

app.post("/api/payments", async (req, res, next) => {
  try {
    const { payment_date, amount_paid, payment_method, fee_id } = req.body;

    if (
      !isValidDate(payment_date) ||
      !isValidAmount(amount_paid) ||
      Number(amount_paid) <= 0 ||
      Number(amount_paid) > 99999999.99 ||
      !isText(payment_method, 30) ||
      !isPositiveInteger(fee_id)
    ) {
      return res.status(400).json({ message: "Invalid payment data" });
    }

    const [fees] = await pool.query(
      "SELECT amount FROM fee WHERE fee_id = ?",
      [fee_id]
    );

    if (!fees.length) {
      return res.status(400).json({ message: "Invalid fee_id" });
    }

    const [payments] = await pool.query(
      "SELECT COALESCE(SUM(amount_paid), 0) AS total_paid FROM payment WHERE fee_id = ?",
      [fee_id]
    );

    const remaining = Number(fees[0].amount) - Number(payments[0].total_paid);

    if (Number(amount_paid) > remaining) {
      return res.status(400).json({ message: "Payment exceeds remaining fee amount" });
    }

    const [result] = await pool.query(
      `INSERT INTO payment (payment_date, amount_paid, payment_method, fee_id)
       VALUES (?, ?, ?, ?)`,
      [payment_date, amount_paid, payment_method.trim(), fee_id]
    );

    res.status(201).json({
      message: "Payment created successfully",
      payment_id: result.insertId
    });
  } catch (error) {
    next(error);
  }
});

app.put("/api/payments/:id", async (req, res, next) => {
  try {
    const { payment_date, amount_paid, payment_method, fee_id } = req.body;

    if (
      !isValidDate(payment_date) ||
      !isValidAmount(amount_paid) ||
      Number(amount_paid) <= 0 ||
      Number(amount_paid) > 99999999.99 ||
      !isText(payment_method, 30) ||
      !isPositiveInteger(fee_id)
    ) {
      return res.status(400).json({ message: "Invalid payment data" });
    }

    const [fees] = await pool.query(
      "SELECT amount FROM fee WHERE fee_id = ?",
      [fee_id]
    );

    if (!fees.length) {
      return res.status(400).json({ message: "Invalid fee_id" });
    }

    const [payments] = await pool.query(
      `SELECT COALESCE(SUM(amount_paid), 0) AS total_paid
       FROM payment
       WHERE fee_id = ? AND payment_id <> ?`,
      [fee_id, req.params.id]
    );

    const remaining = Number(fees[0].amount) - Number(payments[0].total_paid);

    if (Number(amount_paid) > remaining) {
      return res.status(400).json({ message: "Payment exceeds remaining fee amount" });
    }

    const [result] = await pool.query(
      `UPDATE payment
       SET payment_date = ?, amount_paid = ?, payment_method = ?, fee_id = ?
       WHERE payment_id = ?`,
      [payment_date, amount_paid, payment_method.trim(), fee_id, req.params.id]
    );

    if (result.affectedRows === 0) {
      return res.status(404).json({ message: "Payment not found" });
    }

    res.json({ message: "Payment updated successfully" });
  } catch (error) {
    next(error);
  }
});

app.delete("/api/payments/:id", async (req, res, next) => {
  try {
    const [result] = await pool.query(
      "DELETE FROM payment WHERE payment_id = ?",
      [req.params.id]
    );

    if (result.affectedRows === 0) {
      return res.status(404).json({ message: "Payment not found" });
    }

    res.json({ message: "Payment deleted successfully" });
  } catch (error) {
    next(error);
  }
});


// FRONTEND PORTAL API
const portalTables = {
  admission: { pk: "admission_id", columns: ["applicant_first_name", "applicant_last_name", "date_of_birth", "gender", "address", "phone", "application_date", "status"] },
  student: { pk: "student_id", columns: ["first_name", "last_name", "date_of_birth", "phone", "gender", "admission_date", "address", "class_id", "admission_id"] },
  teacher: { pk: "teacher_id", columns: ["first_name", "last_name", "email", "specialization", "phone", "hire_date"] },
  class: { pk: "class_id", columns: ["class_name", "grade_level", "room"] },
  subject: { pk: "subject_id", columns: ["subject_name", "description"] },
  class_subject: { pk: "class_subject_id", columns: ["class_id", "subject_id", "teacher_id"] },
  attendance: { pk: "attendance_id", columns: ["attendance_date", "status", "student_id", "class_id", "teacher_id"] },
  exam: { pk: "exam_id", columns: ["exam_name", "exam_date", "max_score", "class_subject_id"] },
  grade: { pk: "grade_id", columns: ["exam_id", "score", "student_id"] },
  fee: { pk: "fee_id", columns: ["fee_type", "amount", "due_date", "status", "student_id"] },
  payment: { pk: "payment_id", columns: ["payment_date", "amount_paid", "payment_method", "fee_id"] }
};
const portalDependencies = {
  admission: [{ table: "student", column: "admission_id", label: "Students" }],
  student: [{ table: "attendance", column: "student_id", label: "Attendance records" }, { table: "grade", column: "student_id", label: "Grades" }, { table: "fee", column: "student_id", label: "Fees" }],
  teacher: [{ table: "class_subject", column: "teacher_id", label: "Class subjects" }, { table: "attendance", column: "teacher_id", label: "Attendance records" }],
  class: [{ table: "student", column: "class_id", label: "Students" }, { table: "class_subject", column: "class_id", label: "Class subjects" }, { table: "attendance", column: "class_id", label: "Attendance records" }],
  subject: [{ table: "class_subject", column: "subject_id", label: "Class subjects" }],
  class_subject: [{ table: "exam", column: "class_subject_id", label: "Exams" }],
  exam: [{ table: "grade", column: "exam_id", label: "Grades" }],
  fee: [{ table: "payment", column: "fee_id", label: "Payments" }]
};
function getPortalTable(name, res) {
  const table = portalTables[name];
  if (!table) { res.status(404).json({ message: "Unknown record type." }); return null; }
  return table;
}

app.get("/api/dashboard", async (req, res, next) => {
  try {
    const countEntries = await Promise.all(Object.keys(portalTables).map(async name => {
      const [rows] = await pool.query("SELECT COUNT(*) AS total FROM " + name);
      return [name, Number(rows[0].total)];
    }));
    const counts = Object.fromEntries(countEntries);
    const [admissionRows] = await pool.query("SELECT status, COUNT(*) AS total FROM admission GROUP BY status");
    const admissions = { Approved: 0, Pending: 0, Rejected: 0 };
    for (const row of admissionRows) admissions[row.status] = Number(row.total);
    const [recentAdmissions] = await pool.query("SELECT admission_id, applicant_first_name, applicant_last_name, application_date, status FROM admission ORDER BY application_date DESC, admission_id DESC LIMIT 5");
    const [recentPayments] = await pool.query("SELECT p.payment_id, p.amount_paid, p.payment_date, s.first_name, s.last_name FROM payment p JOIN fee f ON p.fee_id = f.fee_id JOIN student s ON f.student_id = s.student_id ORDER BY p.payment_date DESC, p.payment_id DESC LIMIT 5");
    const [feeTotals] = await pool.query("SELECT COALESCE(SUM(amount), 0) AS total FROM fee");
    const [paymentTotals] = await pool.query("SELECT COALESCE(SUM(amount_paid), 0) AS total FROM payment");
    const [attendance] = await pool.query("SELECT DATE_FORMAT(attendance_date, '%Y-%m-%d') AS date, COUNT(*) AS count FROM attendance GROUP BY attendance_date ORDER BY attendance_date DESC LIMIT 7");
    res.json({
      counts, admissions, recentAdmissions, recentPayments,
      feesTotal: Number(feeTotals[0].total).toFixed(2),
      paymentsTotal: Number(paymentTotals[0].total).toFixed(2),
      attendance: attendance.reverse().map(row => ({ date: row.date, count: Number(row.count) }))
    });
  } catch (error) { next(error); }
});

app.get("/api/records/:table", async (req, res, next) => {
  try {
    const table = getPortalTable(req.params.table, res);
    if (!table) return;
    const page = Math.max(1, Math.min(100000, Number.parseInt(req.query.page, 10) || 1));
    const limit = Math.max(1, Math.min(100, Number.parseInt(req.query.limit, 10) || 10));
    const offset = (page - 1) * limit;
    const search = String(req.query.search || "").trim().slice(0, 100);
    const filterField = String(req.query.filterField || "");
    const filterValue = String(req.query.filterValue || "").slice(0, 100);
    const conditions = [];
    const values = [];
    if (search) {
      conditions.push("(" + table.columns.map(column => "CAST(" + column + " AS CHAR) LIKE ?").join(" OR ") + ")");
      for (let i = 0; i < table.columns.length; i++) values.push("%" + search + "%");
    }
    if (filterField && table.columns.includes(filterField) && filterValue) {
      conditions.push(filterField + " = ?");
      values.push(filterValue);
    }
    const where = conditions.length ? " WHERE " + conditions.join(" AND ") : "";
    const [countRows] = await pool.execute("SELECT COUNT(*) AS total FROM " + req.params.table + where, values);
    // LIMIT and OFFSET are validated and bounded integers, so interpolate them as SQL integer literals.
    const [rows] = await pool.execute("SELECT * FROM " + req.params.table + where + " ORDER BY " + table.pk + " DESC LIMIT " + limit + " OFFSET " + offset, values);
    res.json({ rows, total: Number(countRows[0].total) });
  } catch (error) { next(error); }
});

app.get("/api/records/:table/:id/dependencies", async (req, res, next) => {
  try {
    if (!getPortalTable(req.params.table, res)) return;
    const id = Number(req.params.id);
    if (!Number.isSafeInteger(id) || id <= 0) return res.status(400).json({ message: "Invalid record ID." });
    const dependencies = await Promise.all((portalDependencies[req.params.table] || []).map(async item => {
      const [rows] = await pool.execute("SELECT COUNT(*) AS total FROM " + item.table + " WHERE " + item.column + " = ?", [id]);
      return { label: item.label, count: Number(rows[0].total) };
    }));
    res.json({ dependencies });
  } catch (error) { next(error); }
});

app.post("/api/records/:table", async (req, res, next) => {
  try {
    const table = getPortalTable(req.params.table, res);
    if (!table) return;
    const input = req.body && typeof req.body === "object" && !Array.isArray(req.body) ? req.body : {};
    const keys = Object.keys(input);
    if (!keys.length || keys.some(key => !table.columns.includes(key))) return res.status(400).json({ message: "Invalid record fields." });
    const placeholders = keys.map(() => "?").join(", ");
    const [result] = await pool.execute("INSERT INTO " + req.params.table + " (" + keys.join(", ") + ") VALUES (" + placeholders + ")", keys.map(key => input[key] === "" ? null : input[key]));
    res.status(201).json({ success: true, id: result.insertId });
  } catch (error) { next(error); }
});

app.patch("/api/records/:table/:id", async (req, res, next) => {
  try {
    const table = getPortalTable(req.params.table, res);
    if (!table) return;
    const id = Number(req.params.id);
    if (!Number.isSafeInteger(id) || id <= 0) return res.status(400).json({ message: "Invalid record ID." });
    const input = req.body && typeof req.body === "object" && !Array.isArray(req.body) ? req.body : {};
    const keys = Object.keys(input);
    if (!keys.length || keys.some(key => !table.columns.includes(key))) return res.status(400).json({ message: "Invalid record fields." });
    const assignments = keys.map(key => key + " = ?").join(", ");
    const [result] = await pool.execute("UPDATE " + req.params.table + " SET " + assignments + " WHERE " + table.pk + " = ?", [...keys.map(key => input[key] === "" ? null : input[key]), id]);
    if (!result.affectedRows) {
      const [existing] = await pool.execute("SELECT 1 FROM " + req.params.table + " WHERE " + table.pk + " = ?", [id]);
      if (!existing.length) return res.status(404).json({ message: "Record not found." });
    }
    res.json({ success: true });
  } catch (error) { next(error); }
});

app.delete("/api/records/:table/:id", async (req, res, next) => {
  try {
    const table = getPortalTable(req.params.table, res);
    if (!table) return;
    const id = Number(req.params.id);
    if (!Number.isSafeInteger(id) || id <= 0) return res.status(400).json({ message: "Invalid record ID." });
    for (const item of portalDependencies[req.params.table] || []) {
      const [rows] = await pool.execute("SELECT COUNT(*) AS total FROM " + item.table + " WHERE " + item.column + " = ?", [id]);
      if (Number(rows[0].total) > 0) return res.status(409).json({ message: "Cannot delete this record while related records exist." });
    }
    const [result] = await pool.execute("DELETE FROM " + req.params.table + " WHERE " + table.pk + " = ?", [id]);
    if (!result.affectedRows) return res.status(404).json({ message: "Record not found." });
    res.status(204).end();
  } catch (error) { next(error); }
});

// ==============================
// 404 HANDLER
// ==============================

app.use((req, res) => {
  res.status(404).json({
    message: "Route not found"
  });
});


// ==============================
// GLOBAL ERROR HANDLER
// ==============================

app.use((error, req, res, next) => {
  if (res.headersSent) {
    return next(error);
  }

  console.error(error);

  if (error.code === "ER_DUP_ENTRY") {
    return res.status(409).json({
      message: "Duplicate value. This record already exists."
    });
  }

  if (
    error.code === "ER_ROW_IS_REFERENCED_2" ||
    error.code === "ER_NO_REFERENCED_ROW_2"
  ) {
    return res.status(409).json({
      message: "Database relationship constraint error."
    });
  }

  if (error.type === "entity.parse.failed") {
    return res.status(400).json({
      message: "Invalid JSON body."
    });
  }

  if (error.message === "Origin not allowed") {
    return res.status(403).json({
      message: "This origin is not allowed."
    });
  }

  res.status(500).json({
    message: "Internal server error"
  });
});


// ==============================
// START SERVER
// ==============================

const PORT = Number(process.env.PORT || 3000);

const server = app.listen(PORT, () => {
  console.log(`Brightfield Academy API running on port ${PORT}`);
});


// ==============================
// GRACEFUL SHUTDOWN
// ==============================

async function shutdown() {
  console.log("Shutting down server...");

  server.close(async () => {
    try {
      await pool.end();
      console.log("Database pool closed.");
      process.exit(0);
    } catch (error) {
      console.error("Error closing database pool:", error);
      process.exit(1);
    }
  });
}

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);



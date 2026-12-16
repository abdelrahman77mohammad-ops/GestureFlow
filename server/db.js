// Database layer (SQLite, built into Node). Creates the tables and the demonstration data.
import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { hashPassword } from './services/password.js';
import { DEMO_USERS, PATIENTS, VOICE_COMMANDS, SETTINGS } from './seed.js';

const SCHEMA = `
CREATE TABLE IF NOT EXISTS users(
  id INTEGER PRIMARY KEY, username TEXT UNIQUE NOT NULL COLLATE NOCASE, full_name TEXT NOT NULL,
  role TEXT NOT NULL CHECK(role IN ('surgeon','staff','admin')), password_hash TEXT NOT NULL,
  active INTEGER NOT NULL DEFAULT 1, failed_attempts INTEGER NOT NULL DEFAULT 0, locked_until INTEGER,
  tutorial_done INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS sessions(
  token_hash TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id), last_activity INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS patients(
  mrn TEXT PRIMARY KEY, name TEXT NOT NULL, age INTEGER NOT NULL, sex TEXT NOT NULL, allergy TEXT,
  procedure_name TEXT NOT NULL, room TEXT NOT NULL, start_time TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS lab_results(
  id INTEGER PRIMARY KEY, mrn TEXT NOT NULL REFERENCES patients(mrn), test_name TEXT NOT NULL,
  value REAL NOT NULL, unit TEXT NOT NULL, low REAL NOT NULL, high REAL NOT NULL);
CREATE INDEX IF NOT EXISTS lab_mrn ON lab_results(mrn);
CREATE TABLE IF NOT EXISTS image_series(
  id INTEGER PRIMARY KEY, mrn TEXT NOT NULL REFERENCES patients(mrn), position INTEGER NOT NULL,
  title TEXT NOT NULL, file TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS image_mrn ON image_series(mrn);
CREATE TABLE IF NOT EXISTS notes(
  id INTEGER PRIMARY KEY, mrn TEXT NOT NULL REFERENCES patients(mrn),
  text TEXT NOT NULL CHECK(length(text) BETWEEN 1 AND 2000),
  author_id INTEGER NOT NULL REFERENCES users(id), author TEXT NOT NULL, source TEXT NOT NULL, created_at TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS note_mrn ON notes(mrn);
CREATE TABLE IF NOT EXISTS drafts(
  user_id INTEGER PRIMARY KEY REFERENCES users(id), mrn TEXT NOT NULL REFERENCES patients(mrn),
  text TEXT NOT NULL, updated_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS audit(
  id INTEGER PRIMARY KEY, time TEXT NOT NULL, user_id INTEGER, username TEXT NOT NULL, source TEXT NOT NULL,
  mrn TEXT, patient TEXT, command TEXT NOT NULL, result TEXT NOT NULL, reason TEXT NOT NULL DEFAULT '');
CREATE INDEX IF NOT EXISTS audit_time ON audit(time);
CREATE TABLE IF NOT EXISTS settings(
  key TEXT PRIMARY KEY, value REAL NOT NULL, default_value REAL NOT NULL, min REAL NOT NULL, max REAL NOT NULL,
  step REAL NOT NULL, label TEXT NOT NULL, unit TEXT NOT NULL, position INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS voice_commands(
  phrase TEXT PRIMARY KEY, command TEXT NOT NULL, description TEXT NOT NULL, on_card INTEGER NOT NULL, position INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS trials(
  id INTEGER PRIMARY KEY, participant TEXT NOT NULL, created_at TEXT NOT NULL, created_by TEXT NOT NULL,
  complete INTEGER NOT NULL, report TEXT NOT NULL, recording TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS study(
  participant TEXT PRIMARY KEY, gesture_times TEXT NOT NULL, mouse_times TEXT NOT NULL, sus TEXT NOT NULL, created_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS room_state(
  user_id INTEGER PRIMARY KEY REFERENCES users(id), state TEXT NOT NULL, updated_at INTEGER NOT NULL);

-- FR 15.4 and FR 16.5: the database itself refuses to change saved notes and audit entries.
CREATE TRIGGER IF NOT EXISTS notes_no_update BEFORE UPDATE ON notes BEGIN SELECT RAISE(ABORT,'Saved notes cannot be edited'); END;
CREATE TRIGGER IF NOT EXISTS notes_no_delete BEFORE DELETE ON notes BEGIN SELECT RAISE(ABORT,'Saved notes cannot be deleted'); END;
CREATE TRIGGER IF NOT EXISTS audit_no_update BEFORE UPDATE ON audit BEGIN SELECT RAISE(ABORT,'Audit entries cannot be edited'); END;
CREATE TRIGGER IF NOT EXISTS audit_no_delete BEFORE DELETE ON audit BEGIN SELECT RAISE(ABORT,'Audit entries cannot be deleted'); END;
`;

export function openDatabase(file) {
  if (file !== ':memory:') mkdirSync(dirname(file), { recursive: true });
  const db = new DatabaseSync(file);
  db.exec('PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON; PRAGMA busy_timeout=3000;');
  db.exec(SCHEMA);
  if (!db.prepare('SELECT COUNT(*) n FROM users').get().n) seed(db);
  return db;
}

export function transaction(db, work) {
  db.exec('BEGIN IMMEDIATE');
  try { const r = work(); db.exec('COMMIT'); return r; } catch (e) { db.exec('ROLLBACK'); throw e; }
}

function seed(db) {
  const now = new Date().toISOString();
  transaction(db, () => {
    const u = db.prepare('INSERT INTO users(username,full_name,role,password_hash,active,created_at) VALUES(?,?,?,?,?,?)');
    for (const x of DEMO_USERS) u.run(x.username, x.fullName, x.role, hashPassword(x.password), x.active === false ? 0 : 1, now);
    const author = db.prepare("SELECT id, full_name FROM users WHERE role='surgeon' ORDER BY id LIMIT 1").get();
    const p = db.prepare('INSERT INTO patients VALUES(?,?,?,?,?,?,?,?)');
    const l = db.prepare('INSERT INTO lab_results(mrn,test_name,value,unit,low,high) VALUES(?,?,?,?,?,?)');
    const m = db.prepare('INSERT INTO image_series(mrn,position,title,file) VALUES(?,?,?,?)');
    const n = db.prepare('INSERT INTO notes(mrn,text,author_id,author,source,created_at) VALUES(?,?,?,?,?,?)');
    for (const x of PATIENTS) {
      p.run(x.mrn, x.name, x.age, x.sex, x.allergy, x.procedure, x.room, x.start);
      for (const r of x.labs) l.run(x.mrn, ...r);
      x.images.forEach(([title, file], i) => m.run(x.mrn, i + 1, title, file));
      x.notes.forEach((t, i) => n.run(x.mrn, t, author.id, author.full_name, 'voice', new Date(Date.now() - (x.notes.length - i) * 3600e3).toISOString()));
    }
    const s = db.prepare('INSERT INTO settings(key,value,default_value,min,max,step,label,unit,position) VALUES(?,?,?,?,?,?,?,?,?)');
    SETTINGS.forEach((x, i) => s.run(x.key, x.value, x.value, x.min, x.max, x.step, x.label, x.unit, i));
    const c = db.prepare('INSERT INTO voice_commands VALUES(?,?,?,?,?)');
    VOICE_COMMANDS.forEach((x, i) => c.run(x[0], x[1], x[2], x[3] ? 1 : 0, i));
  });
}

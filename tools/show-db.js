// Shows what is stored in the database. It opens the file for reading only, so it can never change anything.
//   npm run db                     how many rows every table has
//   npm run db notes               the newest rows of one table
//   npm run db notes -- --watch    the same, refreshed every second (useful in the demo video)
//   npm run db notes -- --app      the database of the Windows app instead of the one of "npm start"
import { DatabaseSync } from 'node:sqlite';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join, dirname } from 'node:path';

const VIEWS = {
  notes: 'SELECT id, mrn, author, source, created_at, text FROM notes ORDER BY id DESC LIMIT 5',
  drafts: 'SELECT user_id, mrn, updated_at, text FROM drafts',
  audit: 'SELECT id, time, username, source, patient, command, result, reason FROM audit ORDER BY id DESC LIMIT 8',
  users: "SELECT id, username, full_name, role, active, substr(password_hash,1,22)||'...' AS password_hash FROM users ORDER BY id",
  settings: 'SELECT key, value, default_value, min, max, unit FROM settings ORDER BY position',
  patients: 'SELECT mrn, name, age, sex, allergy, procedure_name, room FROM patients ORDER BY start_time',
  lab_results: 'SELECT mrn, test_name, value, unit, low, high FROM lab_results ORDER BY id',
  trials: 'SELECT id, participant, created_at, created_by, complete FROM trials ORDER BY id DESC',
};
const args = process.argv.slice(2), name = args.find((a) => !a.startsWith('--')), root = join(dirname(fileURLToPath(import.meta.url)), '..');
const folder = args.includes('--app') ? join(root, 'dist', 'GestureFlow', 'data') : process.env.DATA_DIR || join(root, 'data'), file = join(folder, 'gestureflow.db');
if (!existsSync(file)) { console.error(`There is no database yet at ${file}. Start the app first.`); process.exit(1); }
if (name && !VIEWS[name]) { console.error(`Choose one of: ${Object.keys(VIEWS).join(', ')}`); process.exit(1); }

const db = new DatabaseSync(file, { readOnly: true });
const short = (v) => (typeof v === 'string' && v.length > 58 ? v.slice(0, 55) + '...' : v);
function show() {
  if (!name) return console.table(Object.fromEntries(Object.keys(VIEWS).map((t) => [t, { rows: db.prepare(`SELECT COUNT(*) n FROM ${t}`).get().n }])));
  const rows = db.prepare(VIEWS[name]).all().map((r) => Object.fromEntries(Object.entries(r).map(([k, v]) => [k, short(v)])));
  console.log(`${name}: ${db.prepare(`SELECT COUNT(*) n FROM ${name}`).get().n} rows`);
  if (rows.length) { const [k] = Object.keys(rows[0]); console.table(Object.fromEntries(rows.map((r) => { const { [k]: id, ...rest } = r; return [` ${id}`, rest]; }))); }
}
if (args.includes('--watch')) { const again = () => { console.clear(); console.log(new Date().toLocaleTimeString('en-GB')); show(); }; again(); setInterval(again, 1000); } else show();

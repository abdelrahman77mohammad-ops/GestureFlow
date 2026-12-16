import { fileURLToPath } from 'node:url';
import { join, dirname } from 'node:path';
import { openDatabase } from './db.js';
import { createApp } from './app.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const dataDir = process.env.DATA_DIR || join(root, 'data');
const port = Number(process.env.PORT) || 5210;
// Reachable from this computer only, unless it runs on a hosting service (NODE_ENV=production).
const host = process.env.HOST || (process.env.NODE_ENV === 'production' ? '0.0.0.0' : '127.0.0.1');

const db = openDatabase(join(dataDir, 'gestureflow.db'));
createApp(db).listen(port, host, (err) => {
  if (err) { console.error(err.message); process.exit(1); }
  console.log(`GestureFlow is running at http://localhost:${port}`);
});
// Started by GestureFlow.exe: stop together with it.
if (process.env.GESTUREFLOW_DESKTOP) process.stdin.resume().on('end', () => { db.close(); process.exit(0); });

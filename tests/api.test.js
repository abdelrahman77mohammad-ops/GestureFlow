import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { openDatabase } from '../server/db.js';
import { createApp } from '../server/app.js';
import { DEMO_USERS } from '../server/seed.js';

let clock = Date.now();
const db = openDatabase(':memory:'), server = createApp(db, { now: () => clock }).listen(0, '127.0.0.1');
await new Promise((ok) => server.once('listening', ok));
after(() => server.close());
const base = `http://127.0.0.1:${server.address().port}/api`;
async function call(cookie, method, path, body, headers = {}) {
  const r = await fetch(base + path, { method, headers: { 'X-GestureFlow': '1', 'Content-Type': 'application/json', ...(cookie ? { Cookie: cookie } : {}), ...headers }, body: body === undefined ? undefined : JSON.stringify(body) });
  const buf = Buffer.from(await r.arrayBuffer()); let json; try { json = JSON.parse(buf); } catch { /* a file */ }
  return { status: r.status, json, buf, cookie: r.headers.get('set-cookie')?.split(';')[0], setCookie: r.headers.get('set-cookie') };
}
const demo = (name) => DEMO_USERS.find((u) => u.username === name);
const login = async (name, password = demo(name).password) => (await call(null, 'POST', '/login', { username: name, password }));
const surgeon = (await login('dr.mohamed')).cookie, staff = (await login('nurse.mariam')).cookie, admin = (await login('admin.omar')).cookie;

test('FR 13.1, 13.6 login and hashed passwords', async () => {
  const r = await login('dr.mohamed'); assert.equal(r.json.role, 'surgeon'); assert.match(r.setCookie, /HttpOnly/); assert.equal((await login('dr.mohamed', 'wrong')).status, 401); assert.equal((await login('nobody', 'wrong')).json.error, 'Wrong username or password.');
  assert.ok(!JSON.stringify(db.prepare('SELECT * FROM users').all()).includes(demo('dr.mohamed').password)); assert.equal((await call(null, 'GET', '/patients')).status, 401);
});
test('FR 13.2 locks for 15 minutes after 5 failures', async () => {
  await call(admin, 'POST', '/users', { username: 'lock.me', fullName: 'Lock Me', role: 'staff', password: 'Right@1234' });
  for (let i = 0; i < 4; i++) assert.equal((await login('lock.me', 'bad')).status, 401); assert.equal((await login('lock.me', 'bad')).status, 423); assert.equal((await login('lock.me', 'Right@1234')).status, 423);
  clock += 15 * 60e3 + 1000; assert.equal((await login('lock.me', 'Right@1234')).status, 200);
});
test('FR 13.3 logs out after 60 idle minutes; background refreshes do not count', async () => {
  const c = (await login('nurse.mariam')).cookie; clock += 40 * 60e3; assert.equal((await call(c, 'GET', '/me', undefined, { 'X-Background': '1' })).status, 200); await call(surgeon, 'GET', '/me'); await call(staff, 'GET', '/me'); await call(admin, 'GET', '/me');
  clock += 21 * 60e3; assert.equal((await call(c, 'GET', '/me')).status, 401); assert.equal((await call(surgeon, 'GET', '/me')).status, 200);
});
test('FR 13.4, 13.5 accounts and roles', async () => {
  const u = await call(admin, 'POST', '/users', { username: 'dr.new', fullName: 'Dr. New', role: 'surgeon', password: 'Newuser@1' }); assert.equal(u.status, 201); assert.equal((await call(admin, 'POST', '/users', { username: 'DR.NEW', fullName: 'x', role: 'surgeon', password: 'Newuser@1' })).status, 409);
  const c = (await login('dr.new', 'Newuser@1')).cookie; for (const p of ['/users', '/audit', '/trials', '/export/audit']) assert.equal((await call(c, 'GET', p)).status, 403, p);
  await call(admin, 'PUT', `/users/${u.json.id}`, { active: false }); assert.equal((await call(c, 'GET', '/me')).status, 401); assert.equal((await login('dr.new', 'Newuser@1')).status, 403);
  const me = (await call(admin, 'GET', '/me')).json; assert.equal((await call(admin, 'PUT', `/users/${me.id}`, { active: false })).status, 400);
});
test('FR 14.1, 14.2, 14.3, 14.5 patient records', async () => {
  assert.equal((await call(surgeon, 'GET', '/patients')).json.length, 4); const r = (await call(staff, 'GET', '/patients/40213')).json; assert.equal(r.labs.length, 6); assert.equal(r.images.length, 3);
  assert.equal((await call(admin, 'GET', '/patients/40213')).status, 403); assert.equal((await call(surgeon, 'GET', '/patients/99999')).status, 404);
});
test('FR 14.4 95% of requests are answered within 500 ms', async () => {
  const t = []; for (let i = 0; i < 100; i++) { const a = performance.now(); await call(surgeon, 'GET', '/patients/40213'); t.push(performance.now() - a); } t.sort((a, b) => a - b); assert.ok(t[94] < 500, `p95 = ${t[94]} ms`);
});
test('FR 15 notes: MRN check, rules, author, and no way to change them', async () => {
  const save = (c, mrn, b) => call(c, 'POST', `/patients/${mrn}/notes`, b); await call(surgeon, 'PUT', '/draft', { mrn: '40213', text: 'The mass looks stable.' });
  assert.equal((await save(surgeon, '40877', { mrn: '40213', text: 'x' })).status, 409); assert.equal((await save(surgeon, '40877', { mrn: '40877', text: 'x' })).status, 409); assert.equal((await call(surgeon, 'GET', '/draft')).json.mrn, '40213');
  assert.equal((await call(surgeon, 'PUT', '/draft', { mrn: '40877', text: 'x' })).status, 409); assert.equal((await save(surgeon, '40213', { mrn: '40213', text: '  ' })).status, 400); assert.equal((await save(surgeon, '40213', { mrn: '40213', text: 'a'.repeat(2001) })).status, 400);
  assert.equal((await save(staff, '40213', { mrn: '40213', text: 'x' })).status, 403); const n = (await save(surgeon, '40213', { mrn: '40213', text: 'The mass looks stable.', source: 'voice' })).json; assert.equal(n.author, 'Dr. Mohamed Ali'); assert.equal(n.source, 'voice');
  assert.equal((await call(surgeon, 'GET', '/draft')).json, null); assert.equal((await call(surgeon, 'GET', '/patients/40213/notes')).json[0].id, n.id);
  for (const m of ['PUT', 'DELETE', 'PATCH']) assert.equal((await call(surgeon, m, `/patients/40213/notes/${n.id}`, {})).status, 404); assert.throws(() => db.exec('DELETE FROM notes'), /cannot be deleted/); assert.throws(() => db.exec("UPDATE notes SET text='x'"), /cannot be edited/);
});
test('FR 16 audit trail: stored, filtered, and never changed', async () => {
  await call(surgeon, 'POST', '/audit', { source: 'gesture', command: 'Next image', result: 'blocked', reason: 'Not armed.', mrn: '40213', username: 'someone.else' });
  const r = (await call(admin, 'GET', '/audit?source=gesture&mrn=40213')).json; assert.equal(r.total, 1); assert.equal(r.rows[0].username, 'dr.mohamed'); assert.equal(r.rows[0].patient, 'Sara Mahmoud'); assert.equal(r.rows[0].reason, 'Not armed.');
  assert.equal((await call(admin, 'GET', '/audit?from=2001-01-01&to=2001-01-02')).json.total, 0); assert.equal((await call(admin, 'DELETE', '/audit')).status, 404); assert.throws(() => db.exec('DELETE FROM audit'), /cannot be deleted/); assert.throws(() => db.exec("UPDATE audit SET reason=''"), /cannot be edited/);
});
test('FR 21 settings: ranges, audit, defaults', async () => {
  assert.equal((await call(surgeon, 'PUT', '/settings', { armingHold: 2 })).status, 403); const bad = await call(admin, 'PUT', '/settings', { autoDisarm: 12, armingHold: 0 }); assert.equal(bad.status, 400); assert.match(bad.json.error, /between 0.5 and 3/);
  const get = async (k) => (await call(surgeon, 'GET', '/settings')).json.find((s) => s.key === k).value; assert.equal(await get('autoDisarm'), 10); await call(admin, 'PUT', '/settings', { armingHold: 1.5 }); assert.equal(await get('armingHold'), 1.5);
  assert.ok((await call(admin, 'GET', '/audit')).json.rows.some((r) => r.command === 'Change setting: Arming hold time' && r.reason === '1 to 1.5 s')); await call(admin, 'POST', '/settings/restore'); assert.equal(await get('armingHold'), 1);
});
test('FR 24 exports carry a stamp and are logged', async () => {
  const c = await call(admin, 'GET', '/export/audit?source=gesture'); assert.match(c.buf.toString(), /Exported on .* by Omar Khaled/); assert.ok(!c.buf.toString().includes(',Voice,'));
  const p = await call(admin, 'GET', '/export/notes/40213'); assert.equal(p.buf.subarray(0, 4).toString(), '%PDF'); assert.ok((await call(admin, 'GET', '/audit')).json.rows.some((r) => r.command === 'Export patient notes (PDF)'));
});
test('FR 20.4 a trial keeps landmarks only', async () => {
  const lm = Array(21).fill([0.5, 0.5]), report = { gestures: [{ name: 'Arm', trials: 1, hits: 1, wrong: 0, missed: 0, recall: 100, medianResponse: 900 }], idleSeconds: 60, falsePositives: { before: 0, after: 0 }, confusion: { columns: ['Arm'], rows: [{ name: 'Arm', values: [1] }] }, speed: {} };
  const t = await call(admin, 'POST', '/trials', { participant: 'P01', complete: true, report, recording: { aspect: 1.33, steps: [], frames: [{ t: 1, image: 'data:image/png;base64,xx', hands: [{ side: 'Left', conf: 0.9, lm, photo: 'zz' }] }] } });
  assert.equal(t.status, 201); const rec = await call(admin, 'GET', `/trials/${t.json.id}/recording`); assert.ok(!/base64|photo/.test(rec.buf.toString())); assert.equal(rec.json.frames[0].hands[0].lm.length, 21);
  assert.equal((await call(admin, 'GET', `/export/trial/${t.json.id}`)).buf.subarray(0, 4).toString(), '%PDF'); assert.match((await call(admin, 'GET', `/export/trial/${t.json.id}?format=csv`)).buf.toString(), /Arm,1,1,0,0,100,900/);
  const s = await call(admin, 'PUT', '/study', { participant: 'P01', gestureTimes: [1, 2, 3, 4, 5], mouseTimes: [1, 2, 3, 4, 5], sus: Array(10).fill(3) }); assert.equal(s.json.length, 1);
});
test('Requests from other sites are refused', async () => {
  const r = await fetch(`${base}/logout`, { method: 'POST', headers: { Cookie: surgeon } }); assert.equal(r.status, 403);
});
test('FR 13.5 staff and admin cannot write a draft note or control the room screen', async () => {
  for (const user of [staff, admin]) {
    const draft = await call(user, 'PUT', '/draft', { mrn: '40213', text: 'Not allowed' });
    assert.equal(draft.status, 403);
    const room = await call(user, 'PUT', '/room', {});
    assert.equal(room.status, 403);
  }
});

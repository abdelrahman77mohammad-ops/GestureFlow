// SS5 Authentication Service (FR 13): login, lockout, idle timeout, accounts and roles.
import { createHash, randomBytes } from 'node:crypto';
import { hashPassword, checkPassword } from './password.js';
import { ApiError } from './errors.js';

export const LOCK_AFTER = 5, LOCK_MS = 15 * 60e3, IDLE_MS = 60 * 60e3;
export const ROLES = ['surgeon', 'staff', 'admin'];
// FR 13.5: each role gets only the actions it needs.
export const PERMISSIONS = {
  surgeon: ['patients.list', 'patients.open', 'viewer.control', 'notes.write'],
  staff: ['patients.list', 'patients.open', 'room.watch'],
  admin: ['patients.list', 'users.manage', 'audit.read', 'settings.write', 'evaluation.run', 'export'],
};
const sha = (t) => createHash('sha256').update(t).digest('hex');
const DUMMY = hashPassword('no such account');

export class AuthService {
  constructor(db, audit, now = () => Date.now()) { this.db = db; this.audit = audit; this.now = now; }

  login(username, password) {
    if (typeof username !== 'string' || typeof password !== 'string' || !username.trim() || !password) throw new ApiError(400, 'Enter a username and a password.');
    const u = this.db.prepare('SELECT * FROM users WHERE username=?').get(username.trim());
    const log = (result, reason) => this.audit.log({ username: u ? u.username : 'unknown user', id: u?.id }, { source: 'mouse', command: 'Log in', result, reason });
    if (!u) { checkPassword(password, DUMMY); log('blocked', 'Wrong username or password.'); throw new ApiError(401, 'Wrong username or password.'); }
    if (u.locked_until && u.locked_until > this.now()) {
      const minutes = Math.ceil((u.locked_until - this.now()) / 60e3);
      log('blocked', 'Account is locked.');
      throw new ApiError(423, `This account is locked. Try again in ${minutes} minute${minutes === 1 ? '' : 's'}.`);
    }
    if (!checkPassword(password, u.password_hash)) {
      const n = u.failed_attempts + 1, lock = n >= LOCK_AFTER;
      this.db.prepare('UPDATE users SET failed_attempts=?, locked_until=? WHERE id=?').run(lock ? 0 : n, lock ? this.now() + LOCK_MS : null, u.id);
      log('blocked', lock ? 'Wrong password. Account locked for 15 minutes.' : 'Wrong username or password.');
      if (lock) throw new ApiError(423, 'Too many failed attempts. This account is locked for 15 minutes.');
      throw new ApiError(401, 'Wrong username or password.');
    }
    if (!u.active) { log('blocked', 'Account is deactivated.'); throw new ApiError(403, 'This account is deactivated. Ask an administrator.'); }
    this.db.prepare('UPDATE users SET failed_attempts=0, locked_until=NULL WHERE id=?').run(u.id);
    const token = randomBytes(32).toString('base64url');
    this.db.prepare('DELETE FROM sessions WHERE last_activity<?').run(this.now() - IDLE_MS);
    this.db.prepare('INSERT INTO sessions VALUES(?,?,?)').run(sha(token), u.id, this.now());
    log('accepted', '');
    return { token, user: this.view(u) };
  }

  // FR 13.3: the session ends after 60 minutes without activity. Background refreshes do not count as activity.
  check(token, background = false) {
    const s = token && this.db.prepare('SELECT s.last_activity, u.* FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token_hash=?').get(sha(token));
    if (!s || !s.active) throw new ApiError(401, 'Please log in.');
    if (this.now() - s.last_activity > IDLE_MS) { this.drop(token); throw new ApiError(401, 'You were logged out after 60 minutes without activity.'); }
    if (!background) this.db.prepare('UPDATE sessions SET last_activity=? WHERE token_hash=?').run(this.now(), sha(token));
    return this.view(s);
  }
  drop(token) { if (token) this.db.prepare('DELETE FROM sessions WHERE token_hash=?').run(sha(token)); }
  logout(token, user) {
    this.drop(token);
    this.db.prepare('DELETE FROM room_state WHERE user_id=?').run(user.id);
    this.audit.log(user, { source: 'mouse', command: 'Log out', result: 'accepted' });
  }

  view(u) {
    return { id: u.id, username: u.username, fullName: u.full_name, role: u.role, active: !!u.active, tutorialDone: !!u.tutorial_done,
      lockedUntil: u.locked_until && u.locked_until > this.now() ? u.locked_until : null, permissions: PERMISSIONS[u.role] };
  }
  finishTutorial(user) { this.db.prepare('UPDATE users SET tutorial_done=1 WHERE id=?').run(user.id); }

  // ---- accounts (FR 13.4) ----
  list() { return this.db.prepare('SELECT * FROM users ORDER BY id').all().map((u) => this.view(u)); }
  one(id) {
    const u = this.db.prepare('SELECT * FROM users WHERE id=?').get(id || 0);
    if (!u) throw new ApiError(404, 'This account was not found.');
    return this.view(u);
  }
  create(admin, b) {
    const { username, fullName, role } = this.validate(b, true);
    if (this.db.prepare('SELECT 1 FROM users WHERE username=?').get(username)) throw new ApiError(409, 'This username is already used.');
    const r = this.db.prepare('INSERT INTO users(username,full_name,role,password_hash,created_at) VALUES(?,?,?,?,?)')
      .run(username, fullName, role, hashPassword(b.password), new Date().toISOString());
    this.audit.log(admin, { source: 'mouse', command: `Create account: ${username}`, result: 'accepted', reason: `Role: ${role}` });
    return this.one(Number(r.lastInsertRowid));
  }
  update(admin, id, b) {
    const old = this.one(id), v = this.validate({ fullName: old.fullName, role: old.role, ...b, username: old.username }, false);
    const active = b.active === undefined ? old.active : !!b.active;
    if (old.id === admin.id && (!active || v.role !== 'admin')) throw new ApiError(400, 'You cannot deactivate your own account or remove your own administrator role.');
    this.db.prepare('UPDATE users SET full_name=?, role=?, active=? WHERE id=?').run(v.fullName, v.role, active ? 1 : 0, id);
    if (b.password) this.db.prepare('UPDATE users SET password_hash=? WHERE id=?').run(hashPassword(b.password), id);
    if (b.password || b.unlock) this.db.prepare('UPDATE users SET failed_attempts=0, locked_until=NULL WHERE id=?').run(id);
    if (!active || v.role !== old.role || (b.password && id !== admin.id)) this.db.prepare('DELETE FROM sessions WHERE user_id=?').run(id);
    const what = active !== old.active ? (active ? 'Activate' : 'Deactivate') : b.unlock ? 'Unlock' : 'Edit';
    this.audit.log(admin, { source: 'mouse', command: `${what} account: ${old.username}`, result: 'accepted', reason: v.role !== old.role ? `Role: ${old.role} to ${v.role}` : '' });
    return this.one(id);
  }
  validate(b, isNew) {
    const username = String(b.username ?? '').trim(), fullName = String(b.fullName ?? '').trim();
    if (!/^[A-Za-z0-9._-]{3,30}$/.test(username)) throw new ApiError(400, 'The username needs 3 to 30 letters, numbers, dots or dashes.');
    if (!fullName || fullName.length > 60) throw new ApiError(400, 'Enter a full name of up to 60 characters.');
    if (!ROLES.includes(b.role)) throw new ApiError(400, 'Choose a role: surgeon, OR staff or administrator.');
    if ((isNew || b.password) && (typeof b.password !== 'string' || b.password.length < 8 || b.password.length > 128)) throw new ApiError(400, 'The password needs at least 8 characters.');
    return { username, fullName, role: b.role };
  }
}

// The HTTP API. Every route checks the session and the role before it calls a service.
import express from 'express';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join, dirname } from 'node:path';
import { AuditService } from './services/audit.js';
import { AuthService } from './services/auth.js';
import { PatientService } from './services/patients.js';
import { SettingsService } from './services/support.js';
import { EvaluationService } from './services/evaluation.js';
import { ApiError } from './services/errors.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const DOCS = { install: 'INSTALL.md', guide: 'USER_GUIDE.md', api: 'API.md', architecture: 'ARCHITECTURE.md', traceability: 'TRACEABILITY.md' };
const CSP = "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; media-src 'self' blob:; worker-src 'self' blob:; frame-ancestors 'none'; base-uri 'none'; form-action 'self'";

export function createApp(db, { now } = {}) {
  const audit = new AuditService(db), auth = new AuthService(db, audit, now), patients = new PatientService(db, audit);
  const settings = new SettingsService(db, audit), evaluation = new EvaluationService(db, audit);
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);
  app.use((req, res, next) => {
    // NFR 3: on a hosting service everything goes over HTTPS.
    if (process.env.NODE_ENV === 'production' && !req.secure && req.path !== '/api/health') return res.redirect(308, `https://${req.hostname}${req.originalUrl}`);
    res.set({ 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer', 'Permissions-Policy': 'camera=(self), microphone=(self)', 'Content-Security-Policy': CSP });
    if (req.secure) res.set('Strict-Transport-Security', 'max-age=31536000');
    next();
  });
  app.use('/vendor/mediapipe', express.static(join(ROOT, 'node_modules/@mediapipe/tasks-vision'), { maxAge: '7d' }));
  app.use(express.static(join(ROOT, 'public'), { setHeaders: (r, p) => r.set('Cache-Control', /\.(task|jpg)$/.test(p) ? 'public, max-age=604800' : 'no-cache') }));

  const api = express.Router();
  api.use((req, res, next) => { res.set('Cache-Control', 'no-store'); next(); });
  // A change must come from our own pages: another site cannot send this custom header.
  api.use((req, res, next) => (['GET', 'HEAD'].includes(req.method) || req.get('X-GestureFlow') ? next() : next(new ApiError(403, 'This request did not come from GestureFlow.'))));
  const small = express.json({ limit: '200kb' }), big = express.json({ limit: '60mb' });
  api.use((req, res, next) => (req.path === '/trials' ? next() : small(req, res, next)));

  const tokenOf = (req) => /(?:^|;\s*)gf_session=([^;]+)/.exec(req.headers.cookie ?? '')?.[1];
  const need = (permission) => (req, res, next) => {
    req.user = auth.check(tokenOf(req), req.get('X-Background') === '1');
    if (permission && !req.user.permissions.includes(permission)) {
      audit.log(req.user, { source: 'mouse', command: `Access ${req.method} ${req.path}`, result: 'blocked', reason: 'This role is not allowed to do that.' });
      throw new ApiError(403, 'Your role is not allowed to do that.');
    }
    next();
  };
  const file = (res, name, type, data) => res.set({ 'Content-Type': type, 'Content-Disposition': `attachment; filename="${name}"` }).send(data);
  const CSV = 'text/csv; charset=utf-8', PDF = 'application/pdf', day = () => new Date().toISOString().slice(0, 10);

  api.get('/health', (q, r) => r.json({ ok: true, app: 'gestureflow' }));

  // SS5 Authentication Service
  api.post('/login', (q, r) => {
    const { token, user } = auth.login(q.body?.username, q.body?.password);
    r.cookie('gf_session', token, { httpOnly: true, sameSite: 'strict', secure: q.secure, path: '/' }).json(user);
  });
  api.post('/logout', need(), (q, r) => { auth.logout(tokenOf(q), q.user); r.clearCookie('gf_session', { path: '/' }).json({ ok: true }); });
  api.get('/me', need(), (q, r) => r.json(q.user));
  api.post('/activity', need(), (q, r) => r.json({ ok: true }));
  api.post('/tutorial-done', need(), (q, r) => { auth.finishTutorial(q.user); r.json({ ok: true }); });
  api.get('/users', need('users.manage'), (q, r) => r.json(auth.list()));
  api.post('/users', need('users.manage'), (q, r) => r.status(201).json(auth.create(q.user, q.body ?? {})));
  api.put('/users/:id', need('users.manage'), (q, r) => r.json(auth.update(q.user, Number(q.params.id), q.body ?? {})));

  // SS6 Patient Records
  api.get('/patients', need('patients.list'), (q, r) => r.json(patients.list()));
  api.get('/patients/:mrn', need('patients.open'), (q, r) => r.json(patients.record(q.params.mrn)));
  api.get('/patients/:mrn/notes', need('patients.open'), (q, r) => { patients.find(q.params.mrn); r.json(patients.notes(q.params.mrn)); });
  api.post('/patients/:mrn/notes', need('notes.write'), (q, r) => r.status(201).json(patients.saveNote(q.user, q.params.mrn, q.body)));
  api.get('/draft', need('notes.write'), (q, r) => r.json(patients.draft(q.user)));
  api.put('/draft', need('notes.write'), (q, r) => r.json(patients.saveDraft(q.user, q.body)));
  api.delete('/draft', need('notes.write'), (q, r) => { patients.discardDraft(q.user); r.json({ ok: true }); });

  // SS7 Audit Reporting
  api.post('/audit', need('viewer.control'), (q, r) => r.status(201).json(audit.logCommand(q.user, q.body)));
  api.get('/audit/recent', need(), (q, r) => r.json(q.user.role === 'staff' ? audit.recentViewer(12) : audit.recent(q.user, 12)));
  api.get('/audit', need('audit.read'), (q, r) => r.json(audit.query(q.query)));
  api.get('/export/audit', need('export'), (q, r) => file(r, `audit-trail-${day()}.csv`, CSV, audit.auditCsv(q.user, q.query, q.query.tz)));
  api.get('/export/notes/:mrn', need('export'), async (q, r) => {
    const p = patients.find(q.params.mrn);
    file(r, `notes-${p.mrn}-${day()}.pdf`, PDF, await audit.notesPdf(q.user, p, patients.notes(p.mrn), q.query.tz));
  });
  api.get('/export/trial/:id', need('export'), async (q, r) => {
    const t = evaluation.get(q.params.id), name = `trial-${t.participant}-${t.id}`;
    if (q.query.format === 'csv') file(r, `${name}.csv`, CSV, audit.trialCsv(q.user, t, q.query.tz));
    else file(r, `${name}.pdf`, PDF, await audit.trialPdf(q.user, t, q.query.tz));
  });

  // SS8 Safety Gate: what the surgeon's screen shows now, so the OR staff can watch it
  api.put('/room', need('viewer.control'), (q, r) => {
    db.prepare('INSERT INTO room_state VALUES(?,?,?) ON CONFLICT(user_id) DO UPDATE SET state=excluded.state, updated_at=excluded.updated_at').run(q.user.id, JSON.stringify(q.body ?? {}), Date.now());
    r.json({ ok: true });
  });
  api.get('/room', need('room.watch'), (q, r) => r.json(
    db.prepare('SELECT u.id,u.full_name AS surgeon,s.state,s.updated_at AS time FROM room_state s JOIN users u ON u.id=s.user_id WHERE s.updated_at>? ORDER BY u.id').all(Date.now() - 20e3)
      .map((x) => ({ ...x, state: JSON.parse(x.state) }))));

  // SS9 Evaluation Service
  api.get('/trials', need('evaluation.run'), (q, r) => r.json(evaluation.list()));
  api.post('/trials', need('evaluation.run'), big, (q, r) => r.status(201).json(evaluation.save(q.user, q.body)));
  api.get('/trials/:id', need('evaluation.run'), (q, r) => r.json(evaluation.get(q.params.id)));
  api.get('/trials/:id/recording', need('evaluation.run'), (q, r) => {
    const t = evaluation.get(q.params.id);
    if (q.query.download) audit.exported(q.user, `recording ${t.participant} (hand landmarks)`);
    file(r, `recording-${t.participant}-${t.id}.json`, 'application/json', evaluation.recording(t.id));
  });
  api.get('/study', need('evaluation.run'), (q, r) => r.json(evaluation.study()));
  api.put('/study', need('evaluation.run'), (q, r) => r.json(evaluation.saveStudy(q.user, q.body)));

  // SS10 System Support
  api.get('/settings', need(), (q, r) => r.json(settings.all()));
  api.put('/settings', need('settings.write'), (q, r) => r.json(settings.update(q.user, q.body)));
  api.post('/settings/restore', need('settings.write'), (q, r) => r.json(settings.restore(q.user)));
  api.get('/commands', need(), (q, r) => r.json(settings.commands()));
  api.get('/docs/:name', need(), (q, r) => {
    if (!Object.hasOwn(DOCS, q.params.name)) throw new ApiError(404, 'This document was not found.');
    r.type('text/plain').send(readFileSync(join(ROOT, 'docs', DOCS[q.params.name]), 'utf8'));
  });

  api.use((q, r, next) => next(new ApiError(404, 'This address does not exist or does not allow this action.')));
  app.use('/api', api);
  app.use((err, req, res, next) => {
    const status = err.status ?? 500;
    if (status >= 500) console.error(err);
    const text = status >= 500 ? 'The server could not finish this request. Nothing was changed.' : err.type === 'entity.too.large' ? 'This request is too large.' : err.message;
    res.status(status).json({ error: text, ...err.extra });
  });
  return app;
}

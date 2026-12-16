// SS7 Audit Reporting (FR 16, FR 24): the command log, its filters and every export.
import PDFDocument from 'pdfkit';
import { ApiError } from './errors.js';

const SOURCES = ['gesture', 'voice', 'mouse'], RESULTS = ['accepted', 'blocked', 'waiting'];
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

export class AuditService {
  constructor(db) { this.db = db; }

  log(user, e) {
    if (!SOURCES.includes(e.source) || !RESULTS.includes(e.result) || !String(e.command ?? '').trim()) throw new ApiError(400, 'This audit entry is not complete.');
    const r = this.db.prepare('INSERT INTO audit(time,user_id,username,source,mrn,patient,command,result,reason) VALUES(?,?,?,?,?,?,?,?,?)')
      .run(new Date().toISOString(), user.id ?? null, user.username, e.source, e.mrn ?? null, e.patient ?? null, String(e.command).slice(0, 120), e.result, String(e.reason ?? '').slice(0, 300));
    return this.db.prepare('SELECT * FROM audit WHERE id=?').get(r.lastInsertRowid);
  }
  // Entries sent by the viewer: the user comes from the session and the patient name from the database.
  logCommand(user, b) {
    const p = b?.mrn ? this.db.prepare('SELECT mrn,name FROM patients WHERE mrn=?').get(String(b.mrn)) : null;
    return this.log(user, { source: b?.source, command: b?.command, result: b?.result, reason: b?.reason, mrn: p?.mrn, patient: p?.name });
  }
  recent(user, n) { return this.db.prepare('SELECT * FROM audit WHERE user_id=? ORDER BY id DESC LIMIT ?').all(user.id, n); }
  recentViewer(n) { return this.db.prepare("SELECT a.* FROM audit a JOIN users u ON u.id=a.user_id WHERE u.role='surgeon' ORDER BY a.id DESC LIMIT ?").all(n); }

  query(f = {}, limit = 500) {
    const w = [], v = [];
    const day = (x, name) => { if (Number.isNaN(Date.parse(x))) throw new ApiError(400, `The "${name}" date is not valid.`); return new Date(x).toISOString(); };
    if (f.from) { w.push('time>=?'); v.push(day(f.from, 'from')); }
    if (f.to) { w.push('time<?'); v.push(day(f.to, 'to')); }
    if (f.mrn) { w.push('mrn=?'); v.push(String(f.mrn)); }
    if (f.source) { if (!SOURCES.includes(f.source)) throw new ApiError(400, 'The source must be gesture, voice or mouse.'); w.push('source=?'); v.push(f.source); }
    const where = w.length ? ' WHERE ' + w.join(' AND ') : '';
    return { total: this.db.prepare('SELECT COUNT(*) n FROM audit' + where).get(...v).n,
      rows: this.db.prepare('SELECT * FROM audit' + where + ' ORDER BY id DESC LIMIT ?').all(...v, limit) };
  }

  // ---- exports (FR 24): each one is stamped and logged ----
  stamp(user, tz) { return `Exported on ${localTime(new Date().toISOString(), tz)} by ${user.fullName} (${user.username})`; }
  exported(user, what, p) { this.log(user, { source: 'mouse', command: `Export ${what}`, result: 'accepted', mrn: p?.mrn, patient: p?.name }); }

  auditCsv(user, f, tz) {
    const { rows } = this.query(f, -1);
    const out = csv([[this.stamp(user, tz)], ['Time', 'User', 'Source', 'Patient', 'MRN', 'Command', 'Result', 'Reason'],
      ...rows.map((r) => [localTime(r.time, tz), r.username, cap(r.source), r.patient, r.mrn, r.command, cap(r.result), r.reason])]);
    this.exported(user, 'audit trail (CSV)');
    return out;
  }
  async notesPdf(user, p, notes, tz) {
    const out = await pdf(`Notes: ${p.name}`, this.stamp(user, tz), (d) => {
      d.font('Helvetica').fontSize(11).fillColor('#333').text(`MRN ${p.mrn}   Age ${p.age}, ${p.sex}   ${p.procedure}, ${p.room}   ${p.allergy ? 'Alert: ' + p.allergy : 'No known allergies'}`).moveDown();
      if (!notes.length) d.text('This patient has no saved notes.');
      for (const n of notes) {
        d.font('Helvetica-Bold').fontSize(10).fillColor('#1f6db5').text(`${localTime(n.time, tz)}   ${n.author}   (${n.source})`);
        d.font('Helvetica').fontSize(11).fillColor('#111').text(n.text).moveDown(0.8);
      }
    });
    this.exported(user, 'patient notes (PDF)', p);
    return out;
  }
  trialCsv(user, t, tz) {
    const r = t.report;
    const out = csv([[this.stamp(user, tz)], ['Participant', t.participant], ['Trial complete', t.complete ? 'Yes' : 'No'], [],
      ['Gesture', 'Trials', 'Hits', 'Wrong', 'Missed', 'Recall %', 'Median response ms'],
      ...r.gestures.map((g) => [g.name, g.trials, g.hits, g.wrong, g.missed, g.recall ?? '', g.medianResponse ?? '']), [],
      ...falseRows(r), [], ...speedRows(r), [],
      ['Confusion matrix (asked / recognised)', ...r.confusion.columns], ...r.confusion.rows.map((x) => [x.name, ...x.values])]);
    this.exported(user, `trial report ${t.participant} (CSV)`);
    return out;
  }
  async trialPdf(user, t, tz) {
    const r = t.report;
    const out = await pdf(`Trial report: ${t.participant}`, this.stamp(user, tz), (d) => {
      if (!t.complete) d.font('Helvetica-Bold').fontSize(11).fillColor('#b3261e').text('This trial was stopped early. It is not a valid approval report.').moveDown(0.5);
      table(d, ['Gesture', 'Trials', 'Hits', 'Wrong', 'Missed', 'Recall', 'Median'], r.gestures.map((g) => [g.name, g.trials, g.hits, g.wrong, g.missed, g.recall == null ? '-' : g.recall + '%', g.medianResponse == null ? '-' : g.medianResponse + ' ms']));
      d.moveDown(); table(d, ['Measure', 'Value'], [...falseRows(r), ...speedRows(r)]);
      d.moveDown(); table(d, ['Asked', ...r.confusion.columns], r.confusion.rows.map((x) => [x.name, ...x.values]));
    });
    this.exported(user, `trial report ${t.participant} (PDF)`);
    return out;
  }
}

const ms = (x) => (x == null ? 'not measured' : x + ' ms');
const falseRows = (r) => [['False positives per hour, before the safety gate', r.falsePositives.before ?? 'not measured'], ['False positives per hour, after the safety gate', r.falsePositives.after ?? 'not measured'], ['Idle time measured', r.idleSeconds + ' s']];
const speedRows = (r) => [['Per-frame processing, median', ms(r.speed.frameMedian)], ['Per-frame processing, 95th percentile', ms(r.speed.frameP95)], ['Gesture to command, median', ms(r.speed.commandMedian)], ['Gesture to command, 95th percentile', ms(r.speed.commandP95)]];
function localTime(iso, tz) {
  const d = new Date(iso), opt = { dateStyle: 'medium', timeStyle: 'medium' };
  try { return d.toLocaleString('en-GB', { ...opt, timeZone: tz || undefined }); } catch { return d.toLocaleString('en-GB', opt); }
}
export function csv(rows) {
  const cell = (x) => {
    let s = String(x ?? '');
    if (typeof x !== 'number' && /^[=+\-@\t\r]/.test(s)) s = "'" + s;       // a spreadsheet must not run text as a formula
    return /[",\r\n]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s;
  };
  return '﻿' + rows.map((r) => r.map(cell).join(',')).join('\r\n') + '\r\n';
}
function pdf(title, stamp, body) {
  return new Promise((ok, no) => {
    const d = new PDFDocument({ size: 'A4', margin: 50, info: { Title: title } }), parts = [];
    d.on('data', (x) => parts.push(x)).on('end', () => ok(Buffer.concat(parts))).on('error', no);
    d.font('Helvetica-Bold').fontSize(20).fillColor('#111').text('GestureFlow').fontSize(15).text(title);
    d.font('Helvetica').fontSize(9).fillColor('#666').text(stamp).text('Demonstration system with simulated patient data. Not for clinical use.').moveDown();
    body(d); d.end();
  });
}
function table(d, head, rows) {
  const x0 = 50, W = 495, first = head.length > 7 ? 75 : head.length > 2 ? 105 : 330, w = head.map((_, i) => (i ? (W - first) / (head.length - 1) : first));
  const line = (cells, bold) => {
    if (d.y > 740) d.addPage();
    const y = d.y; let x = x0;
    if (bold) d.rect(x0, y - 5, W, 19).fill('#111');
    d.font(bold ? 'Helvetica-Bold' : 'Helvetica').fontSize(head.length > 7 ? 7 : 9.5).fillColor(bold ? '#fff' : '#111');
    cells.forEach((c, i) => { d.text(String(c), x + 5, y, { width: w[i] - 6, lineBreak: false }); x += w[i]; });
    d.y = y + 19; d.x = x0;
  };
  line(head, true); rows.forEach((r) => line(r, false));
}

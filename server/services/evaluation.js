// SS9 Evaluation Service (FR 20): stores trials, landmark recordings and the usability study.
import { ApiError } from './errors.js';

const idOf = (x) => {
  const p = String(x ?? '').trim();
  if (!/^[A-Za-z0-9_-]{1,20}$/.test(p)) throw new ApiError(400, 'Enter a participant ID such as P01.');
  return p;
};

export class EvaluationService {
  constructor(db, audit) { this.db = db; this.audit = audit; }

  save(user, b) {
    const participant = idOf(b?.participant), rec = b.recording, r = b.report;
    if (!Array.isArray(r?.gestures) || !r.confusion || !r.speed || !r.falsePositives || !Array.isArray(rec?.frames) || !Array.isArray(rec?.steps)) throw new ApiError(400, 'The trial data is not complete.');
    // FR 20.4: only numbers are kept, so a picture or a video can never be stored.
    const hand = (h) => ({ side: h.side === 'Left' ? 'Left' : 'Right', conf: +h.conf, lm: h.lm.slice(0, 21).map((p) => [+p[0], +p[1]]) });
    const clean = { version: 1, aspect: +rec.aspect || 4 / 3, steps: rec.steps, frames: rec.frames.map((f) => ({ t: +f.t, hands: (f.hands ?? []).slice(0, 2).map(hand) })) };
    const x = this.db.prepare('INSERT INTO trials(participant,created_at,created_by,complete,report,recording) VALUES(?,?,?,?,?,?)')
      .run(participant, new Date().toISOString(), user.fullName, b.complete ? 1 : 0, JSON.stringify(r), JSON.stringify(clean));
    this.audit.log(user, { source: 'mouse', command: `Guided trial: ${participant}`, result: 'accepted', reason: b.complete ? 'Trial complete.' : 'Trial stopped early.' });
    return this.get(Number(x.lastInsertRowid));
  }
  list() { return this.db.prepare('SELECT id,participant,created_at AS time,created_by AS createdBy,complete FROM trials ORDER BY id DESC').all(); }
  get(id) {
    const t = this.db.prepare('SELECT id,participant,created_at AS time,created_by AS createdBy,complete,report FROM trials WHERE id=?').get(Number(id) || 0);
    if (!t) throw new ApiError(404, 'This trial was not found.');
    return { ...t, report: JSON.parse(t.report) };
  }
  recording(id) { return this.db.prepare('SELECT recording FROM trials WHERE id=?').get(Number(id)).recording; }

  study() {
    return this.db.prepare('SELECT * FROM study ORDER BY participant').all()
      .map((r) => ({ participant: r.participant, gestureTimes: JSON.parse(r.gesture_times), mouseTimes: JSON.parse(r.mouse_times), sus: JSON.parse(r.sus) }));
  }
  saveStudy(user, b) {
    const p = idOf(b?.participant);
    const times = (a) => {
      if (!Array.isArray(a) || a.length !== 5 || !a.every((x) => typeof x === 'number' && x > 0 && x < 3600)) throw new ApiError(400, 'Enter a time in seconds for all five tasks, with gestures and with the mouse.');
      return JSON.stringify(a);
    };
    if (!Array.isArray(b.sus) || b.sus.length !== 10 || !b.sus.every((x) => Number.isInteger(x) && x >= 1 && x <= 5)) throw new ApiError(400, 'Answer all 10 SUS questions from 1 to 5.');
    this.db.prepare('INSERT INTO study VALUES(?,?,?,?,?) ON CONFLICT(participant) DO UPDATE SET gesture_times=excluded.gesture_times, mouse_times=excluded.mouse_times, sus=excluded.sus')
      .run(p, times(b.gestureTimes), times(b.mouseTimes), JSON.stringify(b.sus), new Date().toISOString());
    this.audit.log(user, { source: 'mouse', command: `Save study sheet: ${p}`, result: 'accepted' });
    return this.study();
  }
}

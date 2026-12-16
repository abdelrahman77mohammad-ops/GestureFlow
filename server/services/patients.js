// SS6 Patient Records (FR 14, FR 15): records, drafts, and notes that can be added but never changed.
import { ApiError } from './errors.js';
import { transaction } from '../db.js';

// Open/closed principle: a new rule for saving notes is a new class, and nothing else changes.
export class NoteRule { check() { throw new Error('check() must be written by the child class'); } }
export class MrnRule extends NoteRule {
  check(note, record, draft) {
    if (note.mrn !== record.mrn || (draft && draft.mrn !== record.mrn)) return [409, 'The note belongs to a different patient. It was not saved and the draft is kept.'];
    return null;
  }
}
export class EmptyRule extends NoteRule { check(note) { return note.text ? null : [400, 'The note is empty. It was not saved.']; } }
export class LengthRule extends NoteRule { check(note) { return note.text.length <= 2000 ? null : [400, 'The note is longer than 2000 characters. It was not saved and the draft is kept.']; } }

const PATIENT = 'SELECT mrn,name,age,sex,allergy,procedure_name AS procedure,room,start_time AS start FROM patients';

export class PatientService {
  constructor(db, audit, rules = [new MrnRule(), new EmptyRule(), new LengthRule()]) { this.db = db; this.audit = audit; this.rules = rules; }

  list() { return this.db.prepare(`${PATIENT} ORDER BY start_time`).all(); }
  find(mrn) {
    const p = this.db.prepare(`${PATIENT} WHERE mrn=?`).get(String(mrn));
    if (!p) throw new ApiError(404, 'This patient was not found.');
    return p;
  }
  record(mrn) {
    const p = this.find(mrn);
    return { ...p,
      labs: this.db.prepare('SELECT test_name AS test,value,unit,low,high FROM lab_results WHERE mrn=? ORDER BY id').all(p.mrn),
      images: this.db.prepare('SELECT position,title,file FROM image_series WHERE mrn=? ORDER BY position').all(p.mrn),
      notes: this.notes(p.mrn) };
  }
  notes(mrn) { return this.db.prepare('SELECT id,mrn,text,author,source,created_at AS time FROM notes WHERE mrn=? ORDER BY created_at DESC, id DESC').all(String(mrn)); }

  draft(user) { return this.db.prepare('SELECT mrn,text,updated_at AS time FROM drafts WHERE user_id=?').get(user.id) ?? null; }
  saveDraft(user, b) {
    const p = this.find(b?.mrn), old = this.draft(user), text = String(b.text ?? '');
    if (old && old.mrn !== p.mrn) throw new ApiError(409, 'You already have an unsaved draft for another patient.');   // FR 18.2
    if (text.length > 20000) throw new ApiError(400, 'The draft is too long.');
    this.db.prepare('INSERT INTO drafts VALUES(?,?,?,?) ON CONFLICT(user_id) DO UPDATE SET text=excluded.text, updated_at=excluded.updated_at').run(user.id, p.mrn, text, new Date().toISOString());
    return this.draft(user);
  }
  discardDraft(user) { this.db.prepare('DELETE FROM drafts WHERE user_id=?').run(user.id); }

  saveNote(user, mrn, b) {
    const record = this.find(mrn), source = ['voice', 'gesture', 'mouse'].includes(b?.source) ? b.source : 'mouse';
    const note = { mrn: String(b?.mrn ?? ''), text: typeof b?.text === 'string' ? b.text.trim() : '' };
    const draft = this.draft(user), who = { source, command: 'Save note to record', mrn: record.mrn, patient: record.name };
    for (const rule of this.rules) {
      const bad = rule.check(note, record, draft);
      if (bad) { this.audit.log(user, { ...who, result: 'blocked', reason: bad[1] }); throw new ApiError(...bad); }
    }
    return transaction(this.db, () => {
      const r = this.db.prepare('INSERT INTO notes(mrn,text,author_id,author,source,created_at) VALUES(?,?,?,?,?,?)')
        .run(record.mrn, note.text, user.id, user.fullName, source, new Date().toISOString());
      this.discardDraft(user);
      this.audit.log(user, { ...who, result: 'accepted', reason: 'Note saved.' });
      return this.notes(record.mrn).find((n) => n.id === Number(r.lastInsertRowid));
    });
  }
}

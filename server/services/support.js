// SS10 System Support (FR 21, FR 22): settings with safe ranges, and the voice command list.
import { ApiError } from './errors.js';
import { transaction } from '../db.js';

export class RangeRule {
  constructor(min, max) { this.min = min; this.max = max; }
  check(v) { return typeof v === 'number' && Number.isFinite(v) && v >= this.min && v <= this.max; }
}

export class SettingsService {
  constructor(db, audit) { this.db = db; this.audit = audit; }
  all() { return this.db.prepare('SELECT key,value,default_value AS defaultValue,min,max,step,label,unit FROM settings ORDER BY position').all(); }

  update(admin, changes) {
    const now = this.all(), list = Object.entries(changes ?? {}).map(([key, value]) => ({ s: now.find((x) => x.key === key), key, value }));
    for (const { s, key, value } of list) {
      if (!s) throw new ApiError(400, `Unknown setting: ${key}`);
      if (!new RangeRule(s.min, s.max).check(value)) {                                    // FR 21.4
        const reason = `${s.label} must be between ${s.min} and ${s.max} ${s.unit}. The change was not saved.`;
        this.audit.log(admin, { source: 'mouse', command: `Change setting: ${s.label}`, result: 'blocked', reason });
        throw new ApiError(400, reason, { key });
      }
    }
    // FR 21.5: a change is stored together with its audit entry, or not at all.
    transaction(this.db, () => { for (const { s, value } of list) if (value !== s.value) this.write(admin, s, value); });
    return this.all();
  }
  write(admin, s, value) {
    this.db.prepare('UPDATE settings SET value=? WHERE key=?').run(value, s.key);
    this.audit.log(admin, { source: 'mouse', command: `Change setting: ${s.label}`, result: 'accepted', reason: `${s.value} to ${value} ${s.unit}` });
  }
  restore(admin) {                                                                         // FR 21.6
    transaction(this.db, () => {
      for (const s of this.all()) if (s.value !== s.defaultValue) this.write(admin, s, s.defaultValue);
      this.audit.log(admin, { source: 'mouse', command: 'Restore default settings', result: 'accepted' });
    });
    return this.all();
  }
  commands() { return this.db.prepare('SELECT phrase,command,description,on_card AS onCard FROM voice_commands ORDER BY position').all(); }
}

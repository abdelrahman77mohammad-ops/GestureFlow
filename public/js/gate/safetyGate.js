// SS8 Safety Gate (FR 17, 18, 19): the only way to change anything in the viewer.
// Gestures, voice and mouse all arrive here as the same kind of command: { name, source, value }.
export const LABELS = {
  nextImage: 'Next image', previousImage: 'Previous image', zoomIn: 'Zoom in', zoomOut: 'Zoom out', zoom: 'Zoom', pan: 'Pan', resetView: 'Reset view', undo: 'Undo',
  openLabs: 'Open lab results', openNotes: 'Open notes', startNote: 'Start note', endNote: 'End note', saveNote: 'Save note to record', discardNote: 'Discard note',
  switchPatient: 'Switch patient', standby: 'Standby', help: 'Open help', confirm: 'Confirm', cancel: 'Cancel', arm: 'Arm gesture control',
};

// FR 17.1: actions that always ask first. Each child says what it asks and what it does.
export class SensitiveAction {
  constructor(world, value, weak) { this.world = world; this.value = value; this.weak = weak; }
  check() { return null; }                       // a reason to refuse, or null
  needsAnswer() { return true; }
  message() { throw new Error('message() must be written by the child class'); }
  async execute() { throw new Error('execute() must be written by the child class'); }
}
export class SwitchPatientAction extends SensitiveAction {
  get target() { return this.world.patients().find((p) => p.mrn === String(this.value)); }
  label() { return `Switch patient: ${this.target?.name ?? this.value}`; }
  check() {
    const open = this.world.patient(), draft = this.world.draft();
    if (!this.target) return 'This patient is not on today\'s list.';
    if (open && open.mrn === this.target.mrn) return `${open.name} is already open.`;                              // FR 18.3
    if (draft) return 'You have an unsaved note. Save it or discard it first.';                                    // FR 18.1
    return null;
  }
  needsAnswer() { return !!this.world.patient() || !!this.weak; }             // the first record needs no question, unless the name was not heard clearly
  message() { return { title: this.world.patient() ? 'Switch patient?' : 'Open this patient?', text: `Open ${this.target.name}, MRN ${this.target.mrn}.` }; }    // FR 17.5
  execute(source) { return this.world.switchPatient(this.target.mrn, source); }
}
class DraftAction extends SensitiveAction {
  check() {
    const draft = this.world.draft(), open = this.world.patient();
    if (!draft) return 'There is no draft note.';
    if (!open || draft.mrn !== open.mrn) return 'The draft belongs to a different patient.';                       // FR 18.2
    return null;
  }
}
export class SaveNoteAction extends DraftAction {
  label() { return LABELS.saveNote; }
  check() { return super.check() ?? (this.world.draft().text.trim() ? null : 'The draft is empty.'); }
  message() { const p = this.world.patient(); return { title: 'Save note to record?', text: `Note is for ${p.name}, MRN ${p.mrn}.` }; }
  execute(source) { return this.world.saveNote(source); }
}
export class DiscardNoteAction extends DraftAction {
  label() { return LABELS.discardNote; }
  message() { const p = this.world.patient(); return { title: 'Discard this note?', text: `The draft for ${p.name}, MRN ${p.mrn} will be removed.` }; }
  execute(source) { return this.world.discardNote(source); }
}
const SENSITIVE = { switchPatient: SwitchPatientAction, saveNote: SaveNoteAction, discardNote: DiscardNoteAction };
const NOTE_COMMANDS = ['endNote', 'saveNote', 'discardNote'];

export class SafetyGate {
  // world: what the screen can do.  log(entry): the audit trail.  changed(): redraw.
  constructor({ settings, arming, world, log, changed = () => {}, now = () => performance.now() }) {
    Object.assign(this, { settings, arming, world, changed, now });
    this.log = (entry) => { if (!this.practice) log(entry); };
    this.pending = null; this.practice = false; this.busy = false; this.lastPractice = null;
  }
  setPractice(on) { this.pending = null; this.practice = on; this.lastPractice = null; this.changed(); }
  state() { return this.pending ? 'CONFIRM' : this.arming.state(); }
  secondsLeft() { return this.pending ? Math.max(0, (this.pending.until - this.now()) / 1000) : this.arming.isArmed() ? this.arming.secondsLeft(this.now()) : 0; }

  async submit(c) {
    const action = SENSITIVE[c.name] && new SENSITIVE[c.name](this.world, c.value, c.weak);
    const label = action ? action.label() : LABELS[c.name] ?? c.name;
    const done = (status, reason = '') => { if (status !== 'ignored') this.log({ source: c.source, command: label, result: status, reason }); this.changed(); return { status, reason, label }; };

    // FR 17.4: while a question is open only its answer is accepted.
    if (this.pending) {
      if (c.name === 'confirm') return this.answer(true, c.source);
      if (c.name === 'cancel') return this.answer(false, c.source);
      return done('blocked', 'Waiting for confirmation. Answer the question first.');
    }
    if (c.name === 'confirm' || c.name === 'cancel') return c.source === 'gesture' ? { status: 'ignored', reason: '', label } : done('blocked', 'No question is waiting.');

    // FR 2.1, 6.2: gestures need arming. Voice needs arming or the wake word "Flow".
    const armed = this.arming.isArmed();
    if (c.source === 'gesture' && !armed) return done('blocked', `Not armed. Hold an open palm for ${this.settings.armingHold} s first.`);
    if (c.source === 'voice' && !armed && !c.wake && !c.typed && !(NOTE_COMMANDS.includes(c.name) && this.world.draft())) return done('blocked', 'Not armed and no wake word. Start with "Flow".');

    // FR 22.2: practice mode recognises everything and changes nothing, so nothing reaches the audit trail either.
    if (this.practice) { this.arming.noteCommand(this.now()); this.lastPractice = { label, source: c.source }; this.changed(); return { status: 'practice', reason: 'Practice mode. Nothing was changed.', label }; }
    if (this.busy) return done('blocked', 'The last action is still running.');

    if (action) {
      const reason = action.check();
      if (reason) return done('blocked', reason);
      if (action.needsAnswer()) {
        const ms = this.settings.confirmTime * 1000;
        this.pending = { action, label, source: c.source, ...action.message(), until: this.now() + ms, ms };
        return done('waiting', `Sensitive action. Confirm within ${this.settings.confirmTime} seconds.`);
      }
      return this.run(action, label, c.source);
    }
    if (c.name === 'standby') { this.arming.disarm(); return done('accepted', 'Gesture control is off.'); }
    const r = await this.world.run(c.name, c.value, c.source);
    if (r.ok) this.arming.noteCommand(this.now());
    return done(r.ok ? 'accepted' : 'blocked', r.text ?? '');
  }

  async answer(yes, source) {
    const p = this.pending;
    this.pending = null; this.arming.noteCommand(this.now());
    if (!yes) { this.log({ source, command: p.label, result: 'blocked', reason: 'Cancelled by the user. Nothing was changed.' }); this.changed(); return { status: 'blocked', reason: 'Cancelled. Nothing was changed.', label: p.label }; }
    const reason = p.action.check();                    // checked again: something may have changed while the question was open
    if (reason) { this.log({ source, command: p.label, result: 'blocked', reason }); this.changed(); return { status: 'blocked', reason, label: p.label }; }
    return this.run(p.action, p.label, source);
  }
  async run(action, label, source) {
    this.busy = true; this.changed();
    let r;
    try { r = await action.execute(source); } catch (e) { r = { ok: false, text: e.message }; } finally { this.busy = false; }
    if (r.ok) this.arming.noteCommand(this.now());
    if (!r.logged) this.log({ source, command: label, result: r.ok ? 'accepted' : 'blocked', reason: r.text ?? '' });
    this.changed();
    return { status: r.ok ? 'accepted' : 'blocked', reason: r.text ?? '', label };
  }

  // Called several times a second. FR 17.3: no answer in time means no change.
  tick() {
    if (this.pending && this.now() >= this.pending.until) {
      const p = this.pending; this.pending = null; this.arming.noteCommand(this.now());
      const reason = `No answer within ${this.settings.confirmTime} seconds. Nothing was changed.`;
      this.log({ source: p.source, command: p.label, result: 'blocked', reason }); this.changed();
      return { status: 'blocked', reason, label: p.label };
    }
    if (!this.pending && this.arming.tick(this.now())) this.changed();
    return null;
  }
}

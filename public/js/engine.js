// Joins the inputs (SS1, SS2) to the safety gate (SS8) and the gate to the viewer (SS3), notes (SS2, SS6) and audit (SS7).
import { api } from './api.js';
import { GestureManager } from './gesture/managers.js';
import { TrackingManager } from './gesture/tracking.js';
import { CaptureManager } from './speech/capture.js';
import { CommandManager, readDictation } from './speech/grammar.js';
import { SafetyGate } from './gate/safetyGate.js';
import { ImageViewer } from './viewer/imageViewer.js';

const PAN_GAIN = 2.2, ZOOM_GAIN = 2;        // hands 1.5 times as far apart make the image 2.25 times as large
const pref = { get: (k) => { try { return localStorage.getItem('gf_' + k); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem('gf_' + k, v); } catch { /* private window */ } } };

export class Engine extends EventTarget {
  constructor(user) {
    super();
    this.user = user; this.settings = {}; this.commands = []; this.patients = []; this.patient = null; this.draft = null; this.dictating = false;
    this.tab = 'labs'; this.helpOpen = false; this.entries = []; this.heard = null; this.notice = null; this.mode = 'off'; this.commandTimes = [];
    this.viewer = new ImageViewer();
    this.gestures = new GestureManager(this.settings);
    this.camera = new TrackingManager({ onFrame: (f, t0) => this.onFrame(f, t0), onState: () => this.changed() });
    this.mic = new CaptureManager({ onPhrase: (p) => this.hear(p), onState: () => this.changed() });
    this.gate = new SafetyGate({ settings: this.settings, arming: this.gestures.arming, log: (e) => this.log(e), changed: () => this.changed(), world: {
      patients: () => this.patients, patient: () => this.patient, draft: () => this.draft,
      run: (n, v, s) => this.run(n, v, s), switchPatient: (mrn) => this.openPatient(mrn), saveNote: (s) => this.saveNote(s), discardNote: () => this.discardNote() } });
    this.timer = setInterval(() => { const r = this.gate.tick(); if (r) this.tell(r); this.dispatchEvent(new Event('tick')); }, 100);
  }
  get can() { return this.user.permissions.includes('viewer.control'); }

  async load() {
    const [settings, commands, patients] = await Promise.all([api.get('/settings'), api.get('/commands'), api.get('/patients')]);
    this.applySettings(settings); this.commands = commands; this.patients = patients;
    this.voice = new CommandManager(commands, () => this.patients);
    if (!this.can) return;
    const [draft, recent] = await Promise.all([api.get('/draft'), api.get('/audit/recent')]);
    this.entries = recent;
    if (draft) { const r = await this.openPatient(draft.mrn); if (r.ok) { this.draft = { mrn: draft.mrn, text: draft.text }; this.tab = 'notes'; } }   // an unsaved draft survives a restart
  }
  applySettings(list) { this.settingList = list; for (const s of list) this.settings[s.key] = s.value; }
  async refreshSettings() { try { this.applySettings(await api.get('/settings', true)); } catch { /* the old values stay */ } }
  changed() { this.dispatchEvent(new Event('change')); }
  stop() { clearInterval(this.timer); this.camera.stop(); this.mic.stop(); }

  // The page decides where recognised gestures go: 'viewer' and 'practice' reach the gate; 'check' and 'trial' do not.
  setMode(mode) {
    this.mode = mode; this.gestures.arming.disarm(); this.gestures.arming.mustLower = false;
    this.gate.setPractice(mode === 'practice'); this.heard = null; this.notice = null;
    if (mode === 'off') { this.camera.stop(); this.mic.stop(); return; }
    if (pref.get('camera') === 'on') this.camera.start();
    if (pref.get('mic') === 'on' && ['viewer', 'practice'].includes(mode)) this.mic.start(); else this.mic.stop();
  }
  // After a login the microphone starts by itself, so the surgeon never has to touch a button. It can still be turned off.
  voiceOnAtLogin() { if (this.can) pref.set('mic', 'on'); }
  // Which way turns the pages forward. Everyone can choose, and the choice stays on this computer.
  get rightIsNext() { return pref.get('swipe') !== 'left'; }
  switchSwipe() { pref.set('swipe', this.rightIsNext ? 'left' : 'right'); this.changed(); }
  toggleCamera() { const on = !['on', 'starting'].includes(this.camera.state); pref.set('camera', on ? 'on' : 'off'); if (on) this.camera.start(); else this.camera.stop(); }
  toggleMic() { const on = this.mic.state !== 'listening'; pref.set('mic', on ? 'on' : 'off'); if (on) this.mic.start(); else this.mic.stop(); }        // FR 5.5

  // ---- gestures ----
  onFrame(frame, captured) {
    this.gestures.aspect = this.camera.aspect;
    const events = this.gestures.process(frame, { confirming: !!this.gate.pending });
    this.dispatchEvent(new CustomEvent('frame', { detail: { frame, events, captured } }));
    if (this.mode === 'check' || this.mode === 'trial') { this.gestures.arming.tick(frame.t); return; }
    for (const e of events) this.onGesture(e, captured);
  }
  onGesture(e, captured) {
    const v = this.viewer, send = (name, value) => this.send({ name, value, source: 'gesture' }), measure = () => { this.commandTimes.push(performance.now() - captured); if (this.commandTimes.length > 500) this.commandTimes.shift(); };
    const quiet = () => this.gate.practice || this.gate.pending || !this.gestures.arming.isArmed();          // the same rule as for one-time commands
    switch (e.type) {
      case 'SWIPE_LEFT': case 'SWIPE_RIGHT': send((e.type === 'SWIPE_RIGHT') === this.rightIsNext ? 'nextImage' : 'previousImage'); measure(); break;
      case 'THUMBS_UP': send('confirm'); break;
      case 'THUMBS_DOWN': send('cancel'); break;
      case 'ZOOM_START': case 'PAN_START': this.base = { ...v.view }; if (!quiet()) v.remember(); break;
      case 'ZOOM': if (!quiet() && this.base) { this.zoomAndMove(e); this.gestures.arming.noteCommand(e.t); measure(); } break;
      case 'PAN': if (!quiet() && this.base) { v.setPan(this.base.x + e.value[0] * PAN_GAIN, this.base.y + e.value[1] * PAN_GAIN); this.gestures.arming.noteCommand(e.t); measure(); } break;
      case 'ZOOM_END': this.endMove('zoom'); break;
      case 'PAN_END': this.endMove('pan'); break;
      case 'IGNORED': case 'ARMED': this.changed(); break;
    }
  }
  // Both hands together: apart or together zooms, and to the side moves the image the same way.
  zoomAndMove(e) {
    const b = this.base, v = this.viewer, zoom = v.limit(b.zoom * e.value ** ZOOM_GAIN), k = zoom / b.zoom;
    v.view = { ...v.view, zoom }; v.setPan(b.x * k + e.move[0] * PAN_GAIN, b.y * k + e.move[1] * PAN_GAIN);
  }
  // A zoom or a pan is many small steps, so it becomes one command in the audit trail when it ends.
  endMove(name, source = 'gesture') {
    const b = this.base, v = this.viewer.view; this.base = null;
    if (!b || this.gate.pending) return;
    const same = b.zoom === v.zoom && b.x === v.x && b.y === v.y;
    if (same && !this.gate.practice) this.viewer.history.pop();
    if (name === 'pan' && b.zoom === 1 && source === 'gesture' && !this.gate.practice) return;      // nothing to move at 100%, usually a hand seen from the side
    this.send({ name, value: same, source });
  }

  // ---- voice ----
  async hear({ text, confidence = null, typed = false }) {
    const shown = this.heard = { text, confidence, typed, result: '' };
    const say = (r) => { shown.result = r; this.changed(); };
    if (confidence !== null && confidence < this.settings.minSpeech) {                                         // FR 8.1
      this.log({ source: 'voice', command: 'Unclear speech', result: 'blocked', reason: `Confidence ${confidence}%, needs ${this.settings.minSpeech}%.` });
      return say(`Ignored. Confidence ${confidence}%, needs ${this.settings.minSpeech}%.`);
    }
    if (this.dictating) {
      const d = readDictation(text);
      if (d.text) { this.append(d.text); say('Added to the note'); }
      if (d.end) { say('End note'); await this.send({ name: 'endNote', source: 'voice', typed }); }
      return;
    }
    const c = this.voice.parse(text);
    if (!c.error && confidence === null && !typed && c.similarity < 1) {                                       // no confidence value: be strict
      if (c.name === 'switchPatient') c.weak = true; else c.error = 'The speech service gave no confidence, so only exact phrases are accepted.';
    }
    if (c.error) {                                                                                             // FR 8.2
      if (c.wake || typed || this.gestures.arming.isArmed()) this.log({ source: 'voice', command: 'Unrecognised speech', result: 'blocked', reason: c.error });
      return say(c.error);
    }
    const r = await this.send({ name: c.name, value: c.value, weak: c.weak, source: 'voice', wake: c.wake, typed });
    say(r.label);                                                                                              // FR 8.3
  }
  type(text) { if (text.trim()) return this.hear({ text: text.trim(), typed: true }); }                        // FR 8.5

  // ---- every command goes through the gate ----
  async send(c) { const r = await this.gate.submit(c); this.tell(r); return r; }
  mouse(name, value) { return this.send({ name, value, source: 'mouse' }); }
  tell(r) { if (['blocked', 'practice'].includes(r.status)) { this.notice = { ...r, until: performance.now() + 5000 }; this.changed(); } else if (r.status !== 'ignored') { this.notice = null; this.changed(); } }
  async log(entry) {
    if (!this.can) return;
    try { this.entries = [await api.post('/audit', { ...entry, mrn: this.patient?.mrn }), ...this.entries].slice(0, 12); this.auditError = false; } catch (e) { this.auditError = e.status !== 401; }
    this.changed();
  }
  async refreshAudit() { try { this.entries = await api.get('/audit/recent', true); this.changed(); } catch { /* shown on the next command */ } }

  async run(name, value, source) {
    const v = this.viewer, ok = (text = '') => ({ ok: true, text }), no = (text) => ({ ok: false, text });
    if (name !== 'help') this.helpOpen = false;
    if (name === 'help') { this.helpOpen = !this.helpOpen; return ok(this.helpOpen ? 'Quick reference is open.' : 'Quick reference is closed.'); }
    if (!this.patient) return no('Open a patient first.');
    const percent = () => `Zoom ${Math.round(v.view.zoom * 100)}%`;
    switch (name) {
      case 'nextImage': return v.go(1) ? ok(`${v.text}. ${v.images[v.view.index].title}.`) : no('This is the last image.');
      case 'previousImage': return v.go(-1) ? ok(`${v.text}. ${v.images[v.view.index].title}.`) : no('This is the first image.');
      case 'zoomIn': return v.zoomBy(1.5) ? ok(percent()) : no('The image is already at 800%.');
      case 'zoomOut': return v.zoomBy(1 / 1.5) ? ok(percent()) : no('The image is already at 100%.');
      case 'zoom': return value ? no('The image did not change.') : ok(percent());
      case 'pan': return value ? no(v.view.zoom === 1 ? 'Zoom in before moving the image.' : 'The image did not move.') : ok('Image moved.');
      case 'resetView': return v.reset() ? ok('Zoom 100%, centred.') : no('The view is already reset.');
      case 'undo': return v.undo() ? ok(`Last view change undone. ${v.text}.`) : no('There is nothing to undo.');
      case 'openLabs': this.tab = 'labs'; return ok('Showing lab results.');
      case 'openNotes': this.tab = 'notes'; return ok('Showing notes.');
      case 'startNote': return this.startNote();
      case 'endNote': return this.endNote();
      default: return no('Unknown command.');
    }
  }
  async openPatient(mrn) {
    try { const p = await api.get(`/patients/${mrn}`); this.patient = p; this.viewer.load(p); this.flash = true; this.changed(); return { ok: true, text: `${p.name}, MRN ${p.mrn} is open.` }; }
    catch (e) { return { ok: false, text: `The record could not be opened. ${e.message}` }; }
  }

  // ---- notes (FR 7, FR 15) ----
  async startNote() {
    if (this.dictating) return { ok: false, text: 'Dictation is already running.' };
    const draft = this.draft ?? { mrn: this.patient.mrn, text: '' };
    try { await api.put('/draft', draft); } catch (e) { return { ok: false, text: `Dictation did not start. ${e.message}` }; }
    this.draft = draft; this.dictating = true; this.tab = 'notes';
    return { ok: true, text: `Dictating for ${this.patient.name}.` };
  }
  append(text) { this.draft.text = `${this.draft.text} ${text}`.trim(); this.keepDraft(); this.changed(); }
  editDraft(text) { this.draft.text = text; clearTimeout(this.draftTimer); this.draftTimer = setTimeout(() => this.keepDraft(), 500); }
  async keepDraft() { if (!this.draft) return; try { await api.put('/draft', this.draft); this.draftError = ''; } catch (e) { this.draftError = `The draft is only on this screen. ${e.message}`; } this.changed(); }
  async endNote() {
    if (!this.dictating) return { ok: false, text: 'No dictation is running.' };
    this.dictating = false;
    if (!this.draft.text.trim()) { await this.discardNote(); return { ok: true, text: 'Nothing was dictated. The empty draft was removed.' }; }
    return { ok: true, text: 'Draft ready. Say "save note" or "discard note".' };
  }
  async saveNote(source) {
    clearTimeout(this.draftTimer);
    try {
      const note = await api.post(`/patients/${this.draft.mrn}/notes`, { ...this.draft, source });
      this.patient.notes = [note, ...this.patient.notes]; this.draft = null; this.dictating = false; this.draftError = '';
      await this.refreshAudit();
      return { ok: true, text: 'Note saved.', logged: true };                                                  // the server has written the audit entry
    } catch (e) { return { ok: false, text: `Not saved. The draft is kept. ${e.message}`, logged: e.status >= 400 && e.status < 500 }; }   // FR 15.6
  }
  async discardNote() {
    clearTimeout(this.draftTimer);
    try { await api.del('/draft'); } catch (e) { return { ok: false, text: `The draft was not removed. ${e.message}` }; }
    this.draft = null; this.dictating = false; this.draftError = '';
    return { ok: true, text: 'Draft removed.' };
  }

  // What the OR staff see on their own screen.
  roomState() {
    const p = this.patient, q = this.gate.pending;
    return { mrn: p?.mrn ?? null, tab: this.tab, view: this.viewer.view, state: this.gate.state(), seconds: Math.ceil(this.gate.secondsLeft()), question: q ? { title: q.title, text: q.text } : null,
      notice: this.notice ? `${this.notice.label}: ${this.notice.reason}` : null, draft: !!this.draft, dictating: this.dictating, camera: this.camera.state, mic: this.mic.state };
  }
}

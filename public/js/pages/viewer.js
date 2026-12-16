// Screens 2 and 4: main viewer, voice notes and confirmation (surgeon).
import { h, fill } from '../ui.js';
import { api } from '../api.js';
import { stateRing, ringValues, banner, patientList, labTable, noteList, auditRows, cameraView, inputButtons, voiceBox, referenceCard } from './parts.js';

export function viewerPage(main, engine) {
  const v = engine.viewer, ring = stateRing(), cam = cameraView(engine), inputs = inputButtons(engine), voice = voiceBox(engine);
  const head = h('div.banner-text', {}), top = h('section.banner.panel', {}, head, ring.el), list = h('div.list', {}), tabBody = h('div.tab-body', {}), log = h('div.a-rows', {}), overlay = h('div', {}), strip = h('div.notice', { role: 'status' });
  const tab = (k, text) => h('button', { role: 'tab', onclick: () => engine.mouse(k === 'labs' ? 'openLabs' : 'openNotes') }, text), tabs = { labs: tab('labs', 'Lab results'), notes: tab('notes', 'Notes') };
  const tool = (name, text) => h('button', { onclick: () => engine.mouse(name) }, text);
  const stage = h('div.stage', {}, v.el, strip, overlay);
  const question = h('div.confirm', { role: 'alertdialog', 'aria-live': 'assertive' }), bar = h('i', {}), left = h('span', {});

  fill(main, top, h('section.panel.left', {}, h('h2', {}, 'Today\'s patients'), list),
    h('section.center', {}, stage, h('div.tools', {}, tool('previousImage', '‹ Previous'), tool('nextImage', 'Next ›'), tool('zoomOut', 'Zoom out'), tool('zoomIn', 'Zoom in'), tool('resetView', 'Reset view'), tool('undo', 'Undo'), tool('help', 'Help'))),
    h('section.right', {}, cam.el, inputs.el, voice.el, h('div.panel.tabs-box', {}, h('div.tabs', { role: 'tablist' }, tabs.labs, tabs.notes), tabBody)),
    h('section.panel.log', {}, h('h2', {}, 'Audit log'), log));

  // Dragging with the mouse is the same command as a one-hand pinch.
  let drag = null;
  v.el.addEventListener('pointerdown', (e) => { if (e.button || !engine.patient || engine.gate.pending) return; drag = [e.clientX, e.clientY]; v.el.setPointerCapture(e.pointerId); engine.base = { ...v.view }; v.remember(); });
  const move = (e) => { if (!drag || !engine.base || engine.gate.pending) return; const H = v.el.clientHeight; v.setPan(engine.base.x + (e.clientX - drag[0]) / H, engine.base.y + (e.clientY - drag[1]) / H); };
  const up = () => { if (!drag) return; drag = null; const b = engine.base; if (b && b.x === v.view.x && b.y === v.view.y) { v.history.pop(); engine.base = null; return; } engine.endMove('pan', 'mouse'); };
  v.el.onpointermove = move; v.el.onpointerup = up; v.el.onpointercancel = up;

  // ---- drawing: each part is rebuilt only when its own data has changed ----
  const seen = {}, when = (key, value, f) => { if (seen[key] !== value) { seen[key] = value; f(); } };
  function draw() {
    const p = engine.patient, q = engine.gate.pending, d = engine.draft;
    when('patient', p, () => { fill(head, banner(p)); if (engine.flash) { engine.flash = false; top.classList.remove('flash'); void top.offsetWidth; top.classList.add('flash'); } });   // FR 10.5
    when('list', p?.mrn ?? '', () => fill(list, patientList(engine.patients, p?.mrn, (mrn) => engine.mouse('switchPatient', mrn))));
    for (const k of ['labs', 'notes']) tabs[k].setAttribute('aria-selected', engine.tab === k);
    inputs.update(); voice.update();
    const typing = document.activeElement?.classList.contains('draft-text');
    const draftKey = d ? `${d.mrn}|${engine.dictating}|${typing ? 'typing' : d.text}|${engine.draftError ?? ''}` : '';
    when('tab', `${engine.tab}|${p?.mrn}|${p?.notes.length}|${draftKey}`, () => fill(tabBody, !p ? h('p.muted', {}, 'Open a patient to see results and notes.') : engine.tab === 'labs' ? labTable(p) : notes(p, d)));
    when('log', engine.entries[0]?.id + '|' + engine.auditError, () => fill(log, engine.auditError ? h('p.bad-text', {}, '✕ The last command could not be written to the audit trail.') : null, engine.entries.length ? auditRows(engine.entries, 3) : h('p.muted', {}, 'Your commands appear here.')));
    when('question', q, () => {
      fill(overlay, q ? fill(question, h('h2', {}, q.title), h('p', {}, q.text), h('p.small', {}, 'Thumbs-up or say "confirm". Thumbs-down or say "cancel" to stop.'), h('div.bar', {}, bar),
        h('div.row.end', {}, left, h('button', { onclick: () => engine.mouse('cancel') }, 'Cancel'), h('button.primary', { onclick: () => engine.mouse('confirm') }, 'Confirm'))) : engine.helpOpen ? helpCard() : null);
      stage.classList.toggle('asking', !!q);
    });
    when('help', engine.helpOpen, () => { if (!q) fill(overlay, engine.helpOpen ? helpCard() : null); });
    tick();
  }
  const helpCard = () => h('div.help-card', {}, h('div.row.between', {}, h('h2', {}, 'Quick reference'), h('button', { onclick: () => engine.mouse('help') }, 'Close')), referenceCard(engine));
  function notes(p, d) {                                                        // FR 7.3
    const left2000 = d && count(d);
    const box = d ? h('div.draft', {}, h('b', {}, engine.dictating ? '● Dictating. Draft, not saved' : 'Draft, not saved'), h('small', {}, `For ${p.name}, MRN ${d.mrn}`),
      h('textarea.draft-text', { 'aria-label': 'Draft note', value: d.text, oninput: (e) => { engine.editDraft(e.target.value); left2000.textContent = `${e.target.value.length} / 2000`; left2000.className = e.target.value.length > 2000 ? 'bad-text' : ''; } }), h('div.row.between', {}, h('small', {}, engine.dictating ? 'Say "end note" to stop.' : 'Say "save note" or "discard note".'), left2000),
      engine.draftError ? h('p.small.bad-text', {}, engine.draftError) : null,
      h('div.row', {}, engine.dictating ? h('button', { onclick: () => engine.mouse('endNote') }, 'End note') : h('button', { onclick: () => engine.mouse('startNote') }, 'Continue'), h('button', { onclick: () => engine.mouse('discardNote') }, 'Discard'), h('button.primary', { onclick: () => engine.mouse('saveNote') }, 'Save note')))
      : h('button.wide', { onclick: () => engine.mouse('startNote') }, 'Start note');
    return [box, h('h3', {}, 'Saved notes (cannot be edited or deleted)'), ...noteList(p.notes)];
  }
  function count(d) { return h('small', { class: d.text.length > 2000 ? 'bad-text' : '' }, `${d.text.length} / 2000`); }
  function tick() {
    ring.set(...ringValues(engine));
    const q = engine.gate.pending, n = engine.notice;
    if (q) { const s = engine.gate.secondsLeft(); bar.style.width = `${100 * s * 1000 / q.ms}%`; left.textContent = `${Math.ceil(s)} s left`; }
    const text = n && performance.now() < n.until ? `${n.label}: ${n.reason}` : '';
    if (strip.dataset.text !== text) { strip.dataset.text = text; fill(strip, text ? [h('b', { 'aria-hidden': 'true' }, '✕ '), text] : null); strip.hidden = !text; }       // FR 11.3
  }

  // The OR staff screen follows this one.
  let sent = '', sentAt = 0, sending = false;
  const share = setInterval(async () => {
    const now = JSON.stringify(engine.roomState()); if (sending || (now === sent && Date.now() - sentAt < 5000)) return;
    sending = true; try { await api.put('/room', JSON.parse(now), true); sent = now; sentAt = Date.now(); } catch { /* tried again */ } sending = false;
  }, 500);

  strip.hidden = true; engine.addEventListener('change', draw); engine.addEventListener('tick', tick);
  if (engine.patient) v.draw(); else v.load(null);
  draw();
  return () => { clearInterval(share); cam.stop(); engine.removeEventListener('change', draw); engine.removeEventListener('tick', tick); if (engine.dictating) engine.endNote(); engine.gate.pending = null; };
}

// OR staff pages: follow the surgeon's screen, and read patient records. Neither page can change anything.
import { h, fill } from '../ui.js';
import { api } from '../api.js';
import { ImageViewer } from '../viewer/imageViewer.js';
import { stateRing, banner, patientList, labTable, noteList, auditRows, inputPills } from './parts.js';

export function roomPage(main) {
  const v = new ImageViewer(), ring = stateRing(), head = h('div.banner-text', {}), top = h('section.banner.panel', {}, head, ring.el), side = h('div.panel.tabs-box', {}), log = h('div.a-rows', {}), overlay = h('div', {}), strip = h('div.notice', {}), rooms = h('div.row', {}), status = h('div.row', {});
  const body = h('div.room', {}, top, h('section.center', {}, h('div.stage', {}, v.el, strip, overlay), status), side, h('section.panel.log', {}, h('h2', {}, 'Latest commands'), log)), empty = h('div.empty.panel', {}, h('h2', {}, 'No surgeon is using the viewer now'), h('p', {}, 'This page shows the surgeon\'s screen as soon as a surgeon opens the viewer.'));
  fill(main, h('div.title', {}, h('h1', {}, 'Room monitor'), h('p', {}, 'The surgeon\'s screen, live. View only.'), rooms), empty, body);
  let chosen = null, patient = null, sideKey = '', busy = false, stopped = false;
  async function refresh() {
    if (busy) return; busy = true;
    try {
      const all = await api.get('/room', true); if (stopped) return;
      const r = all.find((x) => x.id === chosen) ?? all[0]; empty.hidden = !!r; body.hidden = !r; rooms.hidden = all.length < 2;
      fill(rooms, all.map((x) => h('button', { 'aria-pressed': String(x.id === r?.id), onclick: () => { chosen = x.id; refresh(); } }, x.surgeon)));
      if (!r) return;
      const s = r.state;
      if (s.mrn !== (patient?.mrn ?? null)) { patient = s.mrn ? await api.get(`/patients/${s.mrn}`, true) : null; if (stopped) return; v.load(patient); fill(head, banner(patient)); top.classList.remove('flash'); void top.offsetWidth; top.classList.add('flash'); sideKey = ''; }
      else if (!head.children.length) fill(head, banner(patient));
      v.show(s.view); ring.set(s.state, s.state === 'STANDBY' ? 0 : 1, s.seconds);
      fill(overlay, s.question ? h('div.confirm', {}, h('h2', {}, s.question.title), h('p', {}, s.question.text), h('p.small', {}, `${s.seconds} s left. Only the surgeon can answer.`)) : null);
      fill(strip, s.notice ? `✕ ${s.notice}` : ''); strip.hidden = !s.notice;
      fill(status, h('span', {}, `Surgeon: ${r.surgeon}`), inputPills(s.camera, s.mic), s.draft ? h('span.pill.wait', {}, s.dictating ? '● Dictating a note' : 'Draft note, not saved') : null);
      const entries = await api.get('/audit/recent', true); if (stopped) return; fill(log, auditRows(entries, 3));
      const key = `${s.tab}|${s.mrn}|${entries.find((e) => e.command.startsWith('Save note'))?.id}`;
      if (key !== sideKey) { sideKey = key; if (patient && s.tab === 'notes') patient.notes = await api.get(`/patients/${patient.mrn}/notes`, true); fill(side, h('h2', {}, s.tab === 'labs' ? 'Lab results' : 'Saved notes'), h('div.tab-body', {}, patient ? (s.tab === 'labs' ? labTable(patient) : noteList(patient.notes)) : h('p.muted', {}, 'No patient is open.'))); }
    } catch (e) { if (!stopped && e.status !== 401) { strip.hidden = false; fill(strip, `✕ The live picture has stopped. ${e.message}`); } } finally { busy = false; }
  }
  body.hidden = true; refresh(); const timer = setInterval(refresh, 800);
  return () => { stopped = true; clearInterval(timer); };
}

export function recordsPage(main, engine) {
  const v = new ImageViewer(), head = h('section.banner.panel', {}), list = h('div.list', {}), labs = h('div', {}), notes = h('div', {}), error = h('p.bad-text', {});
  const body = h('div.record', { hidden: true }, head, h('section.center', {}, h('div.stage', {}, v.el), h('div.tools', {}, h('button', { onclick: () => v.go(-1) }, '‹ Previous'), h('button', { onclick: () => v.go(1) }, 'Next ›'), h('button', { onclick: () => v.zoomBy(1 / 1.5) }, 'Zoom out'), h('button', { onclick: () => v.zoomBy(1.5) }, 'Zoom in'), h('button', { onclick: () => v.reset() }, 'Reset view'))), h('section.panel.scroll', {}, h('h2', {}, 'Lab results'), labs, h('h2', {}, 'Saved notes'), notes));
  let run = 0;
  const open = async (mrn) => {
    const mine = ++run; error.textContent = '';
    try { const p = await api.get(`/patients/${mrn}`); if (mine !== run) return; body.hidden = false; fill(head, h('div.banner-text', {}, banner(p))); fill(labs, labTable(p)); fill(notes, noteList(p.notes)); v.load(p); fill(list, patientList(engine.patients, mrn, open)); } catch (e) { error.textContent = e.message; }
  };
  fill(list, patientList(engine.patients, null, open));
  fill(main, h('div.title', {}, h('h1', {}, 'Patient records'), h('p', {}, 'Read only. This does not change the surgeon\'s screen.'), error), h('div.records', {}, h('section.panel.left', {}, h('h2', {}, 'Today\'s patients'), list), body));
}

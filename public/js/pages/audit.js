// Screen 6: Audit trail and export (administrator, FR 16, FR 24)
import { h, fill, table, field, resultPill, message, cap, dialog } from '../ui.js';
import { api } from '../api.js';

export async function auditPage(main, engine) {
  const from = h('input', { type: 'date' }), to = h('input', { type: 'date' }), option = (v, t) => h('option', { value: v }, t);
  const patient = h('select', {}, option('', 'All patients'), engine.patients.map((p) => option(p.mrn, `${p.name}, MRN ${p.mrn}`))), source = h('select', {}, option('', 'All sources'), ['gesture', 'voice', 'mouse'].map((s) => option(s, cap(s))));
  const box = h('div', {}), count = h('p.muted', {}), note = h('div', {});
  let used = {};
  const read = () => {
    const f = {}, day = (x, add) => { const [y, m, d] = x.split('-').map(Number); return new Date(y, m - 1, d + add).toISOString(); };    // whole days in the user's own time zone
    if (from.value) f.from = day(from.value, 0); if (to.value) f.to = day(to.value, 1); if (patient.value) f.mrn = patient.value; if (source.value) f.source = source.value; return f;
  };
  async function load() {
    const { total, rows } = await api.get(`/audit?${new URLSearchParams(used)}`);
    count.textContent = total > rows.length ? `Showing the latest ${rows.length} of ${total} entries. The CSV file contains all of them.` : `${total} ${total === 1 ? 'entry' : 'entries'}`;
    fill(box, table(['Time', 'User', 'Source', 'Patient', 'Command', 'Result', 'Reason'], rows.map((r) => [new Date(r.time).toLocaleString('en-GB'), r.username, cap(r.source), r.patient, h('b', {}, r.command), resultPill(r.result), r.reason]), 'No entry matches this filter.'));
  }
  const attempt = async (f) => { try { fill(note); await f(); } catch (e) { fill(note, message('error', e.message)); } };
  const saved = (name) => { fill(note, message('info', `${name} was downloaded, with your name and the time on it.`)); };
  const pickNotes = () => { const who = h('select', {}, engine.patients.map((p) => option(p.mrn, `${p.name}, MRN ${p.mrn}`))); dialog('Export patient notes', field('Patient', who), (close) => [h('button', { onclick: () => close() }, 'Cancel'), h('button.primary', { onclick: () => { close(); attempt(async () => { saved(await api.download(`/export/notes/${who.value}`)); await load(); }); } }, 'Export PDF')]); };
  fill(main, h('div.title', {}, h('h1', {}, 'Audit trail'), h('div.row', {}, h('button.primary', { onclick: () => attempt(async () => { const n = await api.download('/export/audit', used); await load(); saved(n); }) }, 'Export CSV'), h('button', { onclick: pickNotes }, 'Export patient notes (PDF)'))), note,
    h('form.panel.soft.filter', { onsubmit: (e) => { e.preventDefault(); used = read(); attempt(load); } }, field('From', from), field('To', to), field('Patient', patient), field('Source', source), h('button.primary', { type: 'submit' }, 'Apply filter'), h('button', { type: 'button', onclick: () => { from.value = to.value = patient.value = source.value = ''; used = {}; attempt(load); } }, 'Clear')),
    count, box, h('div.two', {}, h('section.panel.info', {}, h('h2', {}, 'Entries cannot be edited or deleted'), h('p', {}, 'There is no edit or delete button, and the database rejects such requests.'), h('p', {}, 'Settings changes, logins and exports also appear here.')),
      h('section.panel.soft', {}, h('h2', {}, 'Every export carries a stamp'), h('p', {}, `Date, time and your name (${engine.user.fullName}, ${engine.user.username}).`), h('p', {}, 'The CSV file uses the filter that is applied above.'))));
  await load();
}

// Screen 8: Settings (administrator, FR 21)
import { h, fill, message, ask } from '../ui.js';
import { api } from '../api.js';

export async function settingsPage(main, engine) {
  const box = h('section.panel', {}), note = h('div', {}), save = h('button.primary', { onclick: store }, 'Save changes'), undo = h('button', { onclick: () => show(engine.settingList) }, 'Cancel changes');
  let inputs = {};
  const changes = () => Object.fromEntries(engine.settingList.filter((s) => inputs[s.key].value === '' || Number(inputs[s.key].value) !== s.value).map((s) => [s.key, inputs[s.key].value === '' ? null : Number(inputs[s.key].value)]));
  const state = () => { save.disabled = undo.disabled = !Object.keys(changes()).length; };
  function show(list) {
    inputs = {}; fill(note);
    fill(box, list.map((s) => {
      const bar = h('input', { type: 'range', min: s.min, max: s.max, step: s.step, 'aria-label': s.label }), num = h('input', { type: 'number', step: s.step, 'aria-label': `${s.label}, value` });
      bar.value = num.value = s.value; inputs[s.key] = num;
      const row = h('div.setting', {}, h('div', {}, h('b', {}, s.label), h('small', {}, `allowed ${s.min} to ${s.max} ${s.unit}`)), bar, h('span.num', {}, num, s.unit));
      const mark = () => { row.classList.toggle('changed', Number(num.value) !== s.value); row.classList.toggle('bad', num.value === '' || num.value < s.min || num.value > s.max); state(); };
      bar.oninput = () => { num.value = bar.value; mark(); }; num.oninput = () => { bar.value = num.value; mark(); };
      return row;
    })); state();
  }
  async function store() {
    try { engine.applySettings(await api.put('/settings', changes())); show(engine.settingList); fill(note, message('ok', '✓ Saved. The new values are used from now on, and the change is in the audit trail.')); }
    catch (e) { fill(note, message('error', e.message)); }                         // FR 21.4: the server refuses it and the old value stays in use
  }
  fill(main, h('div.title', {}, h('h1', {}, 'Settings'), h('p', {}, 'Tune the system for this room')), box, note, h('div.row.between', {}, h('p.muted', {}, 'Every settings change is recorded in the audit trail.'), h('div.row', {},
    h('button', { onclick: async () => { if (!await ask('Restore the default settings?', 'All seven values go back to their original numbers.', 'Restore')) return; try { engine.applySettings(await api.post('/settings/restore')); show(engine.settingList); fill(note, message('ok', '✓ The default settings are back.')); } catch (e) { fill(note, message('error', e.message)); } } }, 'Restore default settings'), undo, save)));
  show(engine.settingList);
}

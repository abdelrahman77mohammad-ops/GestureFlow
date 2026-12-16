// Screen 7: Evaluation tools (administrator, FR 20, FR 24.2)
import { h, fill, field, table, message, dateTime, pill } from '../ui.js';
import { api } from '../api.js';
import { GestureManager } from '../gesture/managers.js';
import { GESTURES, scoreTrial, percentile, TASKS, SUS, susScore, analyseStudy } from '../evaluation/score.js';
import { cameraView, inputButtons } from './parts.js';

const REPEAT = 4, GESTURE_MS = 5000, REST_MS = 2000, MEANS = { ARMED: 'ARM', ZOOM: 'ZOOM', PAN: 'PAN', SWIPE_LEFT: 'SWIPE_LEFT', SWIPE_RIGHT: 'SWIPE_RIGHT', THUMBS_UP: 'THUMBS_UP' };
const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const ms = (x) => (x == null ? '–' : `${Math.round(x)} ms`), goal = (ok, yes, no) => (ok == null ? null : pill(ok ? yes : no, ok ? 'ok' : 'warn', ok ? '✓' : '✕'));

// FR 20.1: every gesture 4 times in random order, a rest after each one, and idle blocks between them.
function plan(idleMinutes) {
  const out = [], list = shuffle(Object.keys(GESTURES).flatMap((g) => Array(REPEAT).fill(g))), block = idleMinutes * 60e3 / 4;
  list.forEach((g, i) => { if (i % 6 === 0) out.push({ gesture: 'IDLE', ms: block }); out.push({ gesture: 'REST', ms: REST_MS }, { gesture: g, ms: GESTURE_MS }); });
  return out;
}

export async function evaluationPage(main, engine) {
  const cam = cameraView(engine), inputs = inputButtons(engine, false), who = h('input', { value: 'P01' }), idle = h('select', {}, [[1, '1 minute (quick check)'], [10, '10 minutes (for NFR 2)']].map(([v, t]) => h('option', { value: v }, t)));
  const start = h('button.primary', { onclick: begin }, 'Start trial'), stop = h('button', { onclick: () => finish(false), disabled: true }, 'Stop'), prompt = h('div.prompt', {}), note = h('div', {}), speed = h('div', {}), report = h('section.panel', {}), trials = h('div', {}), study = h('div', {});
  let run = null, closed = false;

  // ---- the guided trial ----
  function begin() {
    if (engine.camera.state !== 'on') return fill(note, message('error', 'Turn the camera on first.'));
    if (!/^[A-Za-z0-9_-]{1,20}$/.test(who.value.trim())) return fill(note, message('error', 'Enter a participant ID such as P01.'));
    fill(note); start.disabled = true; stop.disabled = who.disabled = idle.disabled = false; who.disabled = idle.disabled = true;
    run = { steps: plan(Number(idle.value)), i: -1, done: [], frames: [], command: [], frameFrom: engine.camera.frameTimes.length, times: [] };
    next(performance.now());
  }
  function next(t) {
    const r = run, old = r.steps[r.i]; if (old) r.done.push({ gesture: old.gesture, start: r.from, end: t });
    if (++r.i >= r.steps.length) return finish(true);
    r.from = t; r.hit = false; r.live = new GestureManager(engine.settings, engine.camera.aspect); if (r.steps[r.i].gesture !== 'ARM') r.live.arming.arm(t);
    const g = r.steps[r.i].gesture; r.text = g === 'IDLE' ? 'Lower your hands, move and talk naturally' : g === 'REST' ? 'Rest. Lower your hands' : GESTURES[g].prompt;
  }
  function onFrame(e) {
    const r = run; if (!r) return;
    const { frame, captured } = e.detail, g = r.steps[r.i].gesture; r.frames.push(frame); r.times.push(engine.camera.frameTimes.at(-1));
    if (g !== 'ARM') r.live.arming.arm(frame.t);
    for (const x of r.live.process(frame, { confirming: g === 'THUMBS_UP' })) { if (!MEANS[x.type]) continue; r.command.push(performance.now() - captured); if (MEANS[x.type] === g) r.hit = true; }
  }
  function tick() {
    inputs.update(); const r = run;
    if (!r) { const s = engine.camera; fill(prompt, h('b', {}, s.state === 'on' ? 'Ready' : 'Turn the camera on to start'), h('span', {}, `${REPEAT * 6} gestures in random order, with rests and idle blocks`)); drawSpeed(); return; }
    const t = performance.now(), s = r.steps[r.i], left = s.ms - (t - r.from);
    if (engine.camera.state !== 'on') { finish(false); return fill(note, message('error', 'The camera stopped, so the trial was ended early.')); }
    if (left <= 0) return next(t);
    fill(prompt, h('b', {}, r.text), h('span', {}, `Step ${r.i + 1} of ${r.steps.length}, ${Math.ceil(left / 1000)} s${r.hit ? '   ✓ Recognised' : ''}`), h('div.bar', {}, h('i', { style: `width:${100 * (1 - left / s.ms)}%` })));
  }
  async function finish(complete) {
    const r = run; if (!r) return; run = null; start.disabled = who.disabled = idle.disabled = false; stop.disabled = true;
    if (!complete) r.done.push({ gesture: r.steps[r.i].gesture, start: r.from, end: performance.now() });
    if (closed) return;
    const recording = { version: 1, aspect: engine.camera.aspect, steps: r.done, frames: r.frames }, result = scoreTrial(recording, engine.settings, { frame: r.times, command: r.command });
    try { const t = await api.post('/trials', { participant: who.value.trim(), complete, report: result, recording }); show(t); await list(); } catch (e) { show({ participant: who.value, complete, report: result }); fill(note, message('error', `The trial was not stored. ${e.message}`)); }
  }
  function drawSpeed() {                                                            // FR 20.3
    const f = engine.camera.frameTimes, c = engine.commandTimes;
    fill(speed, [['Per-frame processing, median', percentile(f, 0.5)], ['Per-frame processing, 95th percentile', percentile(f, 0.95)], ['Gesture to command, median', shown?.report.speed.commandMedian ?? percentile(c, 0.5)], ['Gesture to command, 95th percentile', shown?.report.speed.commandP95 ?? percentile(c, 0.95)]].map(([a, b]) => h('div.row.between.line', {}, h('span', {}, a), h('b', {}, ms(b)))));
  }

  // ---- the report (FR 20.2) ----
  let shown = null;
  function reportBody(r, old) {
    const f = r.falsePositives, p95 = r.speed.commandP95;
    return [table(['Gesture', 'Trials', 'Hits', 'Wrong', 'Missed', 'Recall', 'Median response'], r.gestures.map((g, i) => [h('b', {}, g.name), g.trials, g.hits, g.wrong, g.missed, g.recall == null ? '–' : h('span', {}, `${g.recall}% `, old ? h('small', {}, `was ${old.gestures[i].recall ?? '–'}% `) : null, goal(g.recall >= 90, 'Goal met', 'Below 90%')), ms(g.medianResponse)])),
      h('p', {}, `False positives per hour: ${f.before ?? 'not measured'} before the safety gate, ${f.after ?? 'not measured'} after it (${r.idleSeconds} s of idle time). `, f.after == null ? null : goal(f.after <= 1, 'Goal met', 'Above 1 per hour'), p95 == null ? null : [` Gesture to command, 95%: ${p95} ms. `, goal(p95 <= 150, 'Goal met', 'Above 150 ms')]),
      r.idleSeconds < 600 ? h('p.small.muted', {}, 'NFR 2 needs a 10-minute idle session, so this false-positive figure is only an indication.') : null,
      h('details', {}, h('summary', {}, 'Confusion matrix'), table(['Asked', ...r.confusion.columns], r.confusion.rows.map((x) => [h('b', {}, x.name), ...x.values])))];
  }
  function show(t) {
    shown = t; const download = (f) => async () => { try { await api.download(...f); } catch (e) { fill(note, message('error', e.message)); } };
    fill(report, h('div.row.between', {}, h('h2', {}, t ? `Trial report: ${t.participant}` : 'Trial report'), t?.id ? h('div.row', {}, h('button', { onclick: download([`/export/trial/${t.id}`]) }, 'Export PDF'), h('button', { onclick: download([`/export/trial/${t.id}`, { format: 'csv' }]) }, 'Export CSV'), h('button', { onclick: download([`/trials/${t.id}/recording`, { download: 1 }]) }, 'Download recording'), h('button', { onclick: () => replay(t) }, 'Replay with other thresholds')) : null),
      !t ? h('p.muted', {}, 'Run a trial or open one from the list.') : [t.complete ? null : message('error', 'This trial was stopped early. It is not a valid approval report.'), reportBody(t.report)], h('p.small.muted', {}, 'Recordings contain hand landmarks only. No video is ever stored or sent.'));
    drawSpeed();
  }
  async function list() { const all = await api.get('/trials'); fill(trials, all.length ? all.map((t) => h('button.patient', { onclick: async () => show(await api.get(`/trials/${t.id}`)) }, h('b', {}, t.participant), h('span', {}, `${dateTime(t.time)}${t.complete ? '' : ', stopped early'}`))) : h('p.muted', {}, 'No trials yet.')); }

  // ---- replay (FR 20.5) ----
  async function replay(t, file) {
    let rec; try { rec = file ?? await api.get(`/trials/${t.id}/recording`); } catch (e) { return fill(note, message('error', e.message)); }
    const keys = ['minTracking', 'armingHold', 'swipeSpeed', 'swipeDistance'], inputsOf = {}, out = h('div', {}), base = t.report.thresholds ?? engine.settings;
    const d = h('dialog.wide', {}, h('h2', {}, `Replay: ${t.participant}`), h('div.filter', {}, keys.map((k) => { const s = engine.settingList.find((x) => x.key === k); inputsOf[k] = h('input', { type: 'number', min: s.min, max: s.max, step: s.step, value: base[k] ?? s.value }); return field(`${s.label} (${s.unit})`, inputsOf[k], `${s.min} to ${s.max}`); })), out,
      h('div.row.end', {}, h('button', { onclick: () => { d.close(); d.remove(); } }, 'Close'), h('button.primary', { onclick: () => {
        const bad = keys.find((k) => !inputsOf[k].checkValidity() || inputsOf[k].value === ''); if (bad) return inputsOf[bad].reportValidity();
        const set = { ...engine.settings, ...base, ...Object.fromEntries(keys.map((k) => [k, Number(inputsOf[k].value)])) }; fill(out, reportBody({ ...scoreTrial(rec, set), speed: t.report.speed }, t.report));
      } }, 'Run replay')), h('p.small.muted', {}, 'This only recalculates the saved recording. The settings in use do not change.'));
    document.body.append(d); d.showModal();
  }
  const pick = h('input', { type: 'file', accept: '.json,application/json', hidden: true, onchange: async () => {
    const f = pick.files[0]; pick.value = ''; if (!f) return;
    try { const rec = JSON.parse(await f.text()); if (!Array.isArray(rec.frames) || !Array.isArray(rec.steps)) throw new Error(); const r = scoreTrial(rec, engine.settings); replay({ participant: f.name, report: r }, rec); } catch { fill(note, message('error', 'This file is not a GestureFlow recording.')); }
  } });

  // ---- usability study (FR 20.6) ----
  function drawStudy(rows) {
    const a = analyseStudy(rows), s1 = (x) => x.toFixed(1) + ' s';
    fill(study, a ? [table(['Task', 'Gestures and voice, mean', 'Mouse, mean'], [...a.tasks.map((t) => [t.name, s1(t.gesture), s1(t.mouse)]), [h('b', {}, 'All five tasks'), h('b', {}, s1(a.gestureTotal)), h('b', {}, s1(a.mouseTotal))]]),
      h('p', {}, `Participants: ${a.n}. Mean SUS score: ${a.sus.toFixed(1)}. `, a.n >= 3 ? goal(a.sus >= 68, 'Goal met', 'Below 68') : 'At least 3 participants are needed.'),
      h('p', {}, a.p == null ? 'The paired t-test needs at least 2 participants with different times.' : `Paired t-test on total time: t(${a.df}) = ${a.t.toFixed(2)}, p = ${a.p < 0.001 ? 'below 0.001' : a.p.toFixed(3)}.`),
      h('div.row', {}, rows.map((r) => h('button', { onclick: () => sheet(r) }, `${r.participant}: SUS ${susScore(r.sus)}`)))] : h('p.muted', {}, 'No study sheets yet.'), h('button.primary', { onclick: () => sheet() }, 'New study sheet'));
  }
  function sheet(old) {
    const id = h('input', { value: old?.participant ?? '', disabled: !!old, placeholder: 'P01' }), err = h('div', {}), cell = (v) => h('input', { type: 'number', min: 0.1, step: 0.1, value: v ?? '' });
    const g = TASKS.map((_, i) => cell(old?.gestureTimes[i])), m = TASKS.map((_, i) => cell(old?.mouseTimes[i])), sus = SUS.map((_, i) => { const s = h('select', {}, ['', 1, 2, 3, 4, 5].map((x) => h('option', { value: x }, x === '' ? '–' : String(x)))); s.value = old?.sus[i] ?? ''; return s; });
    const timer = (input) => { let t0 = 0; const b = h('button', { type: 'button', onclick: () => { if (t0) { input.value = ((performance.now() - t0) / 1000).toFixed(1); t0 = 0; b.textContent = 'Time it'; } else { t0 = performance.now(); b.textContent = 'Stop'; } } }, 'Time it'); return h('div.row', {}, input, b); };
    const d = h('dialog.wide', {}, h('h2', {}, 'Study sheet'), field('Participant ID', id), table(['Task (seconds)', 'Gestures and voice', 'Mouse'], TASKS.map((t, i) => [t, timer(g[i]), timer(m[i])])), table(['System Usability Scale (1 = strongly disagree, 5 = strongly agree)', ''], SUS.map((t, i) => [`${i + 1}. ${t}`, sus[i]])), err,
      h('div.row.end', {}, h('button', { onclick: () => { d.close(); d.remove(); } }, 'Cancel'), h('button.primary', { onclick: async () => { try { drawStudy(await api.put('/study', { participant: id.value, gestureTimes: g.map((x) => Number(x.value)), mouseTimes: m.map((x) => Number(x.value)), sus: sus.map((x) => Number(x.value)) })); d.close(); d.remove(); } catch (e) { fill(err, message('error', e.message)); } } }, 'Save sheet')));
    document.body.append(d); d.showModal();
  }

  fill(main, h('div.title', {}, h('h1', {}, 'Evaluation tools')), note, h('div.eval', {},
    h('section.panel', {}, h('h2', {}, 'Guided gesture trial'), h('div.filter', {}, field('Participant ID', who), field('Idle time', idle), start, stop), prompt, h('p.small.muted', {}, 'Each gesture is asked 4 times in random order. In the idle blocks the participant talks and moves naturally.')),
    h('section.panel', {}, cam.el, inputs.el), h('section.panel', {}, h('h2', {}, 'Speed'), speed, h('h2', {}, 'Saved trials'), trials, h('button', { onclick: () => pick.click() }, 'Open a downloaded recording'), pick)), report, h('section.panel', {}, h('h2', {}, 'Usability study'), study));
  show(null); engine.addEventListener('frame', onFrame); engine.addEventListener('tick', tick); tick();
  await Promise.all([list(), api.get('/study').then(drawStudy)]);
  return () => { closed = true; run = null; cam.stop(); engine.removeEventListener('frame', onFrame); engine.removeEventListener('tick', tick); };
}

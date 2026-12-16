// SS4 Dashboard Interface: the parts that more than one screen uses (FR 10, 11, 12).
import { h, fill, svg, time, cap, resultPill, pill } from '../ui.js';
import { POSE_NAMES } from '../gesture/handFrame.js';

// FR 11.1, 11.4: each state has its own word, shape and colour.
export const STATES = {
  STANDBY: { name: 'Standby', text: 'Hold an open palm up to arm' },
  ARMING: { name: 'Arming', text: 'Keep your palm still' },
  ARMED: { name: 'Armed', text: 'gestures accepted' },
  CONFIRM: { name: 'Confirm?', text: 'to confirm or cancel' },
};
const SHAPES = { STANDBY: 'M24 22v20M40 22v20', ARMING: 'M32 46V20M22 30l10-10 10 10', ARMED: 'M20 33l9 9 16-19', CONFIRM: 'M25 26a7 7 0 1 1 10 7c-3 1.5-3 3-3 5M32 45v.5' };
export function stateRing() {
  const arc = svg('circle', { cx: 32, cy: 32, r: 27, fill: 'none', 'stroke-width': 7, 'stroke-dasharray': '169.6', class: 'arc', transform: 'rotate(-90 32 32)' });
  const shape = svg('path', { fill: 'none', 'stroke-width': 5, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', class: 'shape' });
  const picture = svg('svg', { viewBox: '0 0 64 64', 'aria-hidden': 'true' }, svg('circle', { cx: 32, cy: 32, r: 27, fill: 'none', 'stroke-width': 7, class: 'track' }), arc, shape);
  const name = h('b', { role: 'status' }), text = h('span', {}), el = h('div.state', {}, picture, h('div', {}, name, text));
  let last = '';
  return { el, set(state, part, seconds) {
    if (state !== last) { last = state; el.dataset.state = state; name.textContent = STATES[state].name; shape.setAttribute('d', SHAPES[state]); }
    arc.style.strokeDashoffset = 169.6 * (1 - part);
    const s = STATES[state].text; text.textContent = state === 'ARMED' ? `${seconds} s left, ${s}` : state === 'CONFIRM' ? `${seconds} s left ${s}` : s;
  } };
}
export function ringValues(engine) {
  const g = engine.gate, s = g.state(), left = g.secondsLeft();
  const part = s === 'ARMING' ? g.arming.progress : s === 'ARMED' ? left / engine.settings.autoDisarm : s === 'CONFIRM' ? left / engine.settings.confirmTime : 0;
  return [s, part, Math.ceil(left)];
}

// FR 10.1: the banner.
export function banner(p) {
  if (!p) return [h('div.b-name', {}, 'No patient is open'), h('div.b-info', {}, 'Choose a patient from the list, or say "Flow, open" and the name.')];
  return [h('div.b-name', {}, p.name), h('div.b-info', {}, h('span', {}, `Age ${p.age}, ${p.sex}`), h('span', {}, `MRN ${p.mrn}`), h('span', {}, `${p.procedure}, ${p.room}`)),
    h('div.b-alert', { class: p.allergy ? 'bad' : '' }, p.allergy ? h('b', { 'aria-hidden': 'true' }, '⚠ ') : null, p.allergy ? `Alert: ${p.allergy}` : 'No known allergies')];
}
// FR 10.3, 10.4
export const patientList = (patients, open, choose) => patients.map((p) => h('button.patient', { 'aria-current': open === p.mrn ? 'true' : null, onclick: () => choose(p.mrn) },
  h('b', {}, p.name), h('span', {}, `MRN ${p.mrn}`), h('span', {}, `${p.age} ${p.sex} · ${p.start} · ${p.room}`), open === p.mrn ? h('em', {}, '● Open') : null));

// FR 12.2, 12.3
export function labTable(p) {
  return h('table.labs', {}, h('thead', {}, h('tr', {}, ['Test', 'Result', 'Reference', ''].map((x) => h('th', {}, x)))), h('tbody', {}, p.labs.map((r) => {
    const flag = r.value > r.high ? ['High', '▲'] : r.value < r.low ? ['Low', '▼'] : null;
    return h('tr', { class: flag ? 'flag' : '' }, h('td', {}, r.test), h('td', {}, h('b', {}, String(r.value)), ` ${r.unit}`), h('td.muted', {}, `${r.low} to ${r.high}`), h('td', {}, flag ? pill(flag[0], flag[0] === 'High' ? 'bad' : 'warn', flag[1]) : 'Normal'));
  })));
}
// FR 12.5: the server sends the newest first.
export const noteList = (notes) => notes.length ? notes.map((n) => h('article.note', {}, h('header', {}, `${new Date(n.time).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' })}, ${n.author} (${n.source})`), h('p', {}, n.text))) : [h('p.muted', {}, 'No saved notes.')];

// FR 11.6
export const auditRows = (entries, count) => entries.slice(0, count).map((e) => h('div.a-row', {}, h('time', {}, time(e.time)), h('span', {}, cap(e.source)), h('b', {}, e.command), resultPill(e.result), h('span.reason', { title: e.reason }, e.reason)));

// Camera preview, pose and confidence (FR 1.3, 1.4, 1.5)
export function cameraView(engine, big = false) {
  const canvas = h('canvas', {}), pose = h('b', {}), conf = h('span', {}), off = h('div.cam-off', {}), el = h('div.cam', { class: big ? 'big' : '' }, canvas, h('div.cam-text', {}, pose, conf), off);
  const draw = () => {
    const c = engine.camera, hand = [...engine.gestures.hands].sort((a, b) => b.conf - a.conf)[0], raw = c.frame?.hands[0];
    c.draw(canvas, engine.settings.minTracking); off.hidden = c.state === 'on';
    if (c.state !== 'on') { off.textContent = c.state === 'starting' ? 'Starting the camera…' : c.state === 'unavailable' ? c.reason : 'The camera is off'; pose.textContent = conf.textContent = ''; return; }
    const live = raw && hand, at = live ? hand.center[0] / c.aspect : 0.5;
    pose.textContent = live ? `Pose: ${POSE_NAMES[hand.pose === 'NONE' ? hand.seen : hand.pose]}` : raw ? 'Tracking is uncertain' : 'No hand in view';
    if (at < 0.2 || at > 0.8) pose.textContent = 'Move your hand to the middle';
    conf.textContent = raw ? `Tracking ${Math.round(raw.conf * 100)}%` : '';
  };
  engine.addEventListener('tick', draw); const onFrame = () => draw(); engine.addEventListener('frame', onFrame);
  return { el, stop() { engine.removeEventListener('tick', draw); engine.removeEventListener('frame', onFrame); } };
}
// FR 5.4, 19.5: which inputs are available, always in words.
const CAM = { on: ['Camera on', 'ok', '●'], starting: ['Camera starting', 'wait', '…'], off: ['Camera off', '', '○'], unavailable: ['Camera not available', 'warn', '✕'] };
const MIC = { listening: ['Microphone listening', 'ok', '●'], off: ['Microphone off', '', '○'], unavailable: ['Microphone not available', 'warn', '✕'] };
export const inputPills = (camera, mic) => [pill(...(CAM[camera] ?? CAM.off)), mic === undefined ? null : pill(...(MIC[mic] ?? MIC.off))];
export function inputButtons(engine, withMic = true) {
  const el = h('div.inputs', {});
  let last = '';
  const button = ([name, kind, sign], on, press) => h('button.input', { class: kind, 'aria-pressed': String(on), onclick: press }, h('b', {}, `${sign} ${name}`), h('small', {}, on ? 'Press to turn off' : 'Press to turn on'));
  return { el, update() {
    const c = engine.camera, m = engine.mic, key = [c.state, m.state, c.reason, m.reason].join(); if (key === last) return; last = key;
    const reasons = [c.state === 'unavailable' && c.reason, withMic && m.state === 'unavailable' && m.reason].filter(Boolean);
    fill(el, h('div.row', {}, button(CAM[c.state], ['on', 'starting'].includes(c.state), () => engine.toggleCamera()), withMic ? button(MIC[m.state], m.state === 'listening', () => engine.toggleMic()) : null),
      reasons.length ? h('p.small.bad-text', {}, reasons.join(' ')) : null);
  } };
}
// The voice box: what was heard, what it matched, and typing when there is no microphone (FR 8.3, 8.5, 22.5).
export const EXAMPLES = ['Flow, open Sara Mahmoud', 'Flow, next image', 'Flow, open lab results', 'Flow, start note', 'Flow, help'];
export function voiceBox(engine) {
  const input = h('input', { 'aria-label': 'Type a command', autocomplete: 'off' }), heard = h('p.heard', { role: 'status' });
  const form = h('form.row', { onsubmit: (e) => { e.preventDefault(); const t = input.value; input.value = ''; engine.type(t); } }, input, h('button.primary', { type: 'submit' }, 'Say it'));
  const chips = h('div.chips', {}, EXAMPLES.map((x) => h('button.chip', { type: 'button', onclick: () => { input.value = x; input.focus(); } }, x)));
  return { el: h('div.voice', {}, form, heard, chips), update() {
    const x = engine.heard; input.placeholder = engine.dictating ? 'Type a sentence of the note' : 'Flow, next image'; chips.hidden = engine.dictating;
    fill(heard, x ? [h('span', {}, x.typed ? 'Typed ' : 'Heard '), h('q', {}, x.text), x.confidence === null ? null : h('span', {}, ` ${x.confidence}%`), x.result ? ` → ${x.result}` : ''] : h('span.muted', {}, 'What you say or type appears here.'));
  } };
}
export const gestureCard = (engine) => { const [next, back] = engine.rightIsNext ? ['right', 'left'] : ['left', 'right']; return [['Arm', 'Hold an open palm still, fingers up, for 1 second'], ['Next image', `Tilt your open hand to the ${next}, or swipe it to the ${next}`], ['Previous image', `Tilt or swipe your open hand to the ${back}`], ['Zoom', 'Pinch with both hands, then move them apart or together. Move both to the side to move the image'],
  ['Pan', 'Zoom in first, then pinch with one hand and drag'], ['Confirm', 'Thumbs-up, held for 0.4 seconds'], ['Cancel', 'Thumbs-down, held for 0.4 seconds']]; };
// FR 22.1
export const referenceCard = (engine) => h('div.card-grid', {}, h('section.panel', {}, h('h2', {}, 'Gestures'), h('dl', {}, gestureCard(engine).map(([a, b]) => h('div', {}, h('dt', {}, a), h('dd', {}, a === 'Arm' ? b.replace('1 second', `${engine.settings.armingHold} s`) : b))))),
  h('section.panel', {}, h('h2', {}, 'Voice commands (start with "Flow")'), h('dl', {}, [...engine.commands.filter((c) => c.onCard), { phrase: 'open Ahmed Hassan', description: 'Open a patient (asks first)' }, { phrase: 'switch to Sara Mahmoud', description: 'The same, in other words' }].map((c) => h('div', {}, h('dt', {}, `"${c.phrase}"`), h('dd', {}, c.description))))));

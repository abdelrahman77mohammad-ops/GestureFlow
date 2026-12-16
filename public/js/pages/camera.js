// Screen 3: Camera check and gesture test. Nothing here reaches the viewer.
import { h, fill, pill, time } from '../ui.js';
import { cameraView, inputButtons, stateRing } from './parts.js';

const swipeChoice = (engine) => { const text = h('span', {}), el = h('div.row.between', {}, text, h('button', { onclick: () => { engine.switchSwipe(); show(); } }, 'Switch direction')), show = () => { text.textContent = engine.rightIsNext ? 'Hand to the right: next image. Hand to the left: previous image.' : 'Hand to the left: next image. Hand to the right: previous image.'; }; show(); return el; };
const NAMES = { ARMED: 'Open palm', SWIPE_LEFT: 'Swipe left', SWIPE_RIGHT: 'Swipe right', ZOOM_END: 'Zoom', PAN_END: 'Pan', THUMBS_UP: 'Thumbs-up', THUMBS_DOWN: 'Thumbs-down' };
export function cameraPage(main, engine) {
  const cam = cameraView(engine, true), inputs = inputButtons(engine, false), ring = stateRing(), log = h('div.g-log', {}), range = h('p.distance', {}), light = h('p.small', {}), rows = [], a = engine.gestures.arming, s = engine.settings;
  let last = null, hold = 0;
  const add = (name, text, result) => { rows.unshift({ name, text, result, at: new Date() }); rows.length = Math.min(rows.length, 9); list(); };
  const list = () => fill(log, rows.length ? rows.map((r) => h('div.g-row', {}, h('div', {}, h('b', {}, r.name), h('span', {}, `${time(r.at)}  ${r.text}`)), pill(r.result, r.result === 'Accepted' ? 'ok' : 'warn', r.result === 'Accepted' ? '✓' : '✕'))) : h('p.muted', {}, 'Turn the camera on and try a gesture.'));
  const onFrame = (e) => {
    const { frame, events } = e.detail, hand = engine.gestures.hands[0];
    for (const x of events) {
      if (x.type === 'ARMED') add('Open palm', `held for ${s.armingHold} s, gesture control is armed`, 'Accepted');
      else if (x.type === 'IGNORED') add(NAMES[x.of], x.reason, 'Ignored');
      else if (x.type.startsWith('SWIPE')) { if (a.isArmed()) { a.noteCommand(frame.t); add(NAMES[x.type], `speed ${x.value.speed} hand-sizes/s, length ${x.value.length}`, 'Accepted'); } else add(NAMES[x.type], 'not armed', 'Ignored'); }
      else if (x.type.startsWith('THUMBS')) add(NAMES[x.type], x.type === 'THUMBS_UP' ? 'held 0.4 s, confirm signal' : 'held 0.4 s, cancel signal', 'Accepted');
      else if (x.type === 'ZOOM' || x.type === 'PAN') { last = x; a.noteCommand(frame.t); }
      else if (NAMES[x.type]) { add(NAMES[x.type], x.type === 'ZOOM_END' ? `two hands pinching, ×${(last?.value ?? 1).toFixed(2)}` : 'one hand pinching, smoothed', 'Accepted'); }
    }
    if (hold > 0.15 && a.progress === 0 && !a.isArmed() && !engine.gestures.hands.length) add('Arming hold', 'the hand left the camera view', 'Cancelled');
    hold = a.progress;
    const size = hand?.size, size0 = (x) => x.size <= 0.6;                                                     // FR 3.5: a hand is about 0.5 of the picture at 40 cm and 0.14 at 100 cm
    const rate = Math.round(engine.camera.fps);
    light.textContent = rate < 20 ? `The camera takes only ${rate} pictures a second. Add light so fast swipes are seen.` : `The camera takes ${rate} pictures a second.`; light.classList.toggle('bad-text', rate < 20);
    const at = hand && hand.center[0] / engine.camera.aspect;
    range.textContent = at !== undefined && (at < 0.22 || at > 0.78) && size0(hand) ? 'Move your hand to the middle, so there is room to swipe.' : !frame.hands.length ? 'Show one hand to the camera.' : !size ? `Tracking is below ${s.minTracking}%, so gestures are ignored.` : size > 0.6 ? 'Your hand is very close. Move back a little.' : size < 0.1 ? 'Your hand is far away. Come closer.' : 'The distance is good (about 40 to 100 cm).';
  };
  const tick = () => { const armed = a.isArmed(), left = a.secondsLeft(performance.now()); ring.set(a.state(), armed ? left / s.autoDisarm : a.progress, Math.ceil(left)); inputs.update(); if (engine.camera.state !== 'on') range.textContent = light.textContent = ''; };
  fill(main, h('div.title', {}, h('h1', {}, 'Camera check'), h('p', {}, 'See what the system sees before you use it. Nothing on this page changes a record.')),
    h('div.cam-grid', {}, h('section.panel', {}, cam.el, h('div.row.between', {}, ring.el, range), light, inputs.el, engine.can ? swipeChoice(engine) : null), h('section.panel', {}, h('h2', {}, 'Gesture log'), log),
      h('section.panel.soft.full', {}, h('h2', {}, 'How to read this screen'), h('ul', {}, h('li', {}, `Hold an open palm still, fingers up, for ${s.armingHold} s to arm. The ring fills as you hold.`), h('li', {}, 'To turn a page, tilt your open hand to one side, or swipe it quickly. Bring it upright again before the next one.'), h('li', {}, 'Slow waves and quick repeats are ignored, and the log says why.'), h('li', {}, `Tracking below ${s.minTracking}% is ignored. The video never leaves this computer.`)))));
  list(); tick(); engine.addEventListener('frame', onFrame); engine.addEventListener('tick', tick);
  return () => { cam.stop(); engine.removeEventListener('frame', onFrame); engine.removeEventListener('tick', tick); };
}

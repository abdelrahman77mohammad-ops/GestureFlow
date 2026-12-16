// Builds hand landmarks for the tests, so every gesture can be repeated exactly.
export const ASPECT = 4 / 3;
const KNUCKLE = { 5: [-0.3, -0.95], 9: [0, -1], 13: [0.25, -0.95], 17: [0.45, -0.8] };
function shape(pose) {
  const p = Array.from({ length: 21 }, () => [0, 0]);
  const finger = (base, open) => {
    const [x, y] = KNUCKLE[base]; p[base] = [x, y];
    const steps = open ? [0.45, 0.7, 0.9] : [0.25, 0.05, -0.2];
    steps.forEach((s, i) => { p[base + 1 + i] = [x * (open ? 1 + s * 0.4 : 1), y - s]; });
  };
  const open = { OPEN_PALM: [1, 1, 1, 1], FIST: [0, 0, 0, 0], PINCH: [1, 1, 1, 1], THUMBS_UP: [0, 0, 0, 0], THUMBS_DOWN: [0, 0, 0, 0] }[pose];
  [5, 9, 13, 17].forEach((b, i) => finger(b, open[i]));
  p[1] = [-0.3, -0.2]; p[2] = [-0.55, -0.45]; p[3] = [-0.75, -0.65]; p[4] = [-0.95, -0.8];
  if (pose === 'FIST') { p[3] = [-0.35, -0.75]; p[4] = [-0.1, -0.8]; }
  if (pose === 'PINCH') { p[6] = [-0.5, -1.2]; p[7] = [-0.62, -1.15]; p[8] = [-0.7, -1.05]; p[3] = [-0.68, -0.75]; p[4] = [-0.72, -0.98]; }
  if (pose.startsWith('THUMBS')) {          // a fist turned on its side, with the thumb pointing up or down
    const s = pose === 'THUMBS_UP' ? 1 : -1;
    for (let i = 0; i < 21; i++) p[i] = [p[i][1] * -1, p[i][0] * s];
    p[2] = [0.45, -0.45 * s]; p[3] = [0.45, -0.8 * s]; p[4] = [0.45, -1.1 * s];
  }
  return p;
}
export function hand(pose, x, y, { size = 0.18, conf = 0.95, side = 'Right', tilt = 0 } = {}) {
  const a = tilt * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
  const lm = shape(pose).map(([u, v]) => { const r = [u * c - v * s, u * s + v * c]; return [(x * ASPECT + r[0] * size) / ASPECT, y + r[1] * size]; });
  return { side, conf, lm };
}
// Feeds frames to a GestureManager at 30 frames a second and collects the events.
export class Player {
  constructor(manager, t = 1000) { this.m = manager; this.t = t; this.events = []; this.options = {}; }
  frame(...hands) { const e = this.m.process({ t: this.t, hands }, this.options); this.events.push(...e); this.t += 1000 / 30; return e; }
  hold(ms, ...hands) { const n = Math.round(ms * 30 / 1000); for (let i = 0; i < n; i++) this.frame(...hands); return this; }
  move(ms, make) { const n = Math.max(2, Math.round(ms * 30 / 1000)); for (let i = 1; i <= n; i++) this.frame(...[make(i / n)].flat()); return this; }
  none(ms) { return this.hold(ms); }
  types() { return this.events.map((e) => e.type); }
  clear() { this.events = []; return this; }
}
export const SETTINGS = { armingHold: 1, autoDisarm: 10, confirmTime: 8, minTracking: 60, minSpeech: 60, swipeSpeed: 6, swipeDistance: 1.5 };

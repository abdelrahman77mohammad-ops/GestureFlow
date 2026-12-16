// SS1 Gesture Recognition: one class per gesture (FR 3, FR 4).
// Liskov: every child takes the same input and returns a list of events, so GestureManager treats them all alike.
export class GestureDetector {
  detect() { throw new Error('detect() must be written by the child class'); }
}

// FR 3.1, 4.1, 4.2: fast, long, mostly straight and horizontal, at least 600 ms after the last one.
// In a dark room a webcam takes few pictures and a fast hand is so blurred that the model loses it. A slow hand is
// not blurred, so a hand that is lost and comes back further along was moving fast. Four ways to see one swipe:
//   1. the hand is followed all the way,
//   2. it is lost on the way and comes back as an open hand,
//   3. it leaves the picture at the side it was moving to,
//   4. the arm rests and the open hand tilts to one side, like turning a page. This is how most people swipe.
const LOST_MS = 500, FASTEST = 45;        // no hand moves more than 45 hand-sizes a second: that is a tracking error
export class SwipeDetector extends GestureDetector {
  constructor(settings) { super(); this.settings = settings; this.paths = new Map(); this.last = this.lastMove = -Infinity; this.reported = -Infinity; }
  detect(hands, t, { width = 4 / 3 } = {}) {
    const out = [], add = (e) => { if (e) out.push(e); };
    for (const [id, p] of this.paths) {
      if (t - p.t > LOST_MS) this.paths.delete(id);
      else if (t - p.t > 120 && !p.left && !hands.some((h) => h.id === id)) { p.left = true; const m = p.sure >= 3 && this.leaving(p.points, width); if (m) { add(this.decide(m, t)); this.paths.delete(id); } }
    }
    for (const h of hands) {
      let p = this.paths.get(h.id);
      const open = h.seen === 'OPEN_PALM';
      if (open) { if (!p) this.paths.set(h.id, p = { points: [], t, sure: 0 }); p.open = t; p.sure++; }
      if (!p) continue;
      p.t = t; p.left = false;
      if (['FIST', 'PINCH', 'THUMBS_UP', 'THUMBS_DOWN'].includes(h.pose) || t - p.open > 500) { this.paths.delete(h.id); continue; }
      const q = { t, x: h.center[0], y: h.center[1], tip: h.tipX, angle: h.angle, size: h.size, open }, b = p.points.at(-1);
      if (b && Math.hypot(q.x - b.x, q.y - b.y) / q.size / ((t - b.t) / 1000) > FASTEST) p.points = [];
      p.points.push(q);
      while (t - p.points[0].t > 700) p.points.shift();
      const tilt = hands.length === 1 ? this.tilt(p, q) : null, m = p.sure < 3 ? null : tilt || this.measure(p.points);      // FR 4.3: an open hand in at least 3 pictures
      if (m) { const e = this.decide(m, t); if (e && e.type !== 'IGNORED') p.points = [q]; else if (e && /600/.test(e.reason)) p.points = [q]; add(e); }
    }
    return out;
  }
  // The best movement that ends at the newest point.
  measure(points) {
    const b = points.at(-1); let best = null;
    for (const [i, a] of points.slice(0, -1).entries()) {
      const size = (a.size + b.size) / 2, palm = b.x - a.x, tip = b.tip - a.tip, dx = Math.abs(a.angle) < 30 && Math.abs(b.angle) < 30 && Math.abs(tip) > Math.abs(palm) ? (palm + tip) / 2 : palm, length = Math.abs(dx) / size;
      if (b.t - a.t < 60 || Math.abs(b.y - a.y) > 0.6 * Math.abs(dx) || length < this.settings.swipeDistance) continue;
      let lost = 0, moving = false;
      for (let k = i + 1; k < points.length; k++) {
        const u = points[k - 1], v = points[k], dt = v.t - u.t;
        if (dt > 100) lost += dt - 33; else if (Math.sign(dx) * (v.x - u.x) / v.size / (dt / 1000) > 1.5) moving = true;
      }
      // Lost on the way: it must come back as an open hand of about the same size, or be seen moving the same way.
      if (lost && !moving && !(a.open && b.open && a.size / b.size > 0.72 && a.size / b.size < 1.39)) continue;
      const speed = length / ((b.t - a.t - lost * 0.6) / 1000);          // nobody knows how long the hand rested while it was lost
      if (!best || speed > best.speed) best = { speed, length, dx };
    }
    return best;
  }
  // The hand is upright, then it tilts at least 25 degrees. One tilt is one swipe, however long it is held: the hand
  // must be upright again before the next one, so the way back never counts. A slow lean is not a swipe.
  tilt(p, q) {
    const far = 25 * this.settings.swipeDistance / 1.5, side = Math.abs(q.angle);
    if (side < 20) { p.upright ??= { from: q.t, y: q.y }; p.upright.to = q.t; return null; }
    const u = p.upright;
    if (!u) return null;
    if (q.t - u.to > LOST_MS) { p.upright = null; return null; }
    if (side < far || side > 105) return null;
    const fast = p.points.some((a) => q.t - a.t <= 350 && Math.sign(q.angle) * (q.angle - a.angle) >= 20) || q.t - p.points.at(-2)?.t > 100;
    if (!fast || u.to - u.from < 80 || Math.abs(q.y - u.y) > 0.9 * q.size) return null;      // still turning: the next picture may show enough
    p.upright = null;
    return { speed: this.settings.swipeSpeed, length: +(3.8 * Math.sin(side * Math.PI / 360)).toFixed(1), dx: q.angle, tilt: true };
  }
  leaving(points, width) {
    const b = points.at(-1), a = points.findLast((p) => b.t - p.t >= 30 && b.t - p.t <= 300 && Math.abs(b.x - p.x) / b.size > 0.35);
    if (!a) return null;
    const dx = b.x - a.x, length = Math.abs(dx) / b.size, speed = length / ((b.t - a.t) / 1000), room = dx < 0 ? b.x : width - b.x;
    return speed >= this.settings.swipeSpeed * 0.7 && Math.abs(b.y - a.y) <= 0.6 * Math.abs(dx) && room < 1.4 * b.size ? { speed: Math.max(speed, this.settings.swipeSpeed), length, dx } : null;
  }
  decide(m, t) {
    const type = m.dx < 0 ? 'SWIPE_LEFT' : 'SWIPE_RIGHT', value = { speed: +m.speed.toFixed(1), length: +m.length.toFixed(1) };
    if (m.speed < this.settings.swipeSpeed) {
      if (t - this.reported < 800 || t - this.last < 800) return null;
      this.reported = t;
      return { type: 'IGNORED', of: type, t, value, reason: `Too slow: ${value.speed} hand-sizes/s, needs ${this.settings.swipeSpeed}` };
    }
    if (!m.tilt && t - this.lastMove < 1000 && type !== this.lastType) {
      this.reported = t;
      return { type: 'IGNORED', of: type, t, value, reason: 'The hand came back after the last swipe (600 ms rule, 1 s for the way back)' };
    }
    this.lastMove = t; this.lastType = type;
    if (t - this.last < 600) {
      this.reported = t;
      return { type: 'IGNORED', of: type, t, value, reason: `Only ${Math.round(t - this.last)} ms after the last swipe, needs 600` };
    }
    this.last = t;
    return { type, t, value };
  }
}

const pinching = (hands) => hands.filter((h) => h.pose === 'PINCH');
const HOLD_MS = 450;                       // a pinch that is lost for less than this is still the same pinch

// FR 3.2: two hands pinching. The value is how much the distance between them has changed since the start, and
// "move" is how far both hands moved together, so the image can be zoomed and moved in one movement.
export class ZoomDetector extends GestureDetector {
  constructor() { super(); this.start = null; }
  detect(hands, t, { armed, confirming }) {
    const two = pinching(hands);
    if (two.length === 2 && armed && !confirming) {
      const [a, b] = two.map((h) => h.pinchPoint), gap = Math.max(0.02, Math.hypot(a[0] - b[0], a[1] - b[1])), middle = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
      this.seen = t;
      if (!this.start) { this.start = { gap, middle }; this.smooth = 1; this.move = [0, 0]; return [{ type: 'ZOOM_START', t }]; }
      this.smooth += 0.5 * (gap / this.start.gap - this.smooth);
      this.move = this.move.map((v, i) => v + 0.5 * (middle[i] - this.start.middle[i] - v));
      return [{ type: 'ZOOM', t, value: this.smooth, move: [...this.move] }];
    }
    if (this.start && (t - this.seen > HOLD_MS || !armed || confirming)) { this.start = null; return [{ type: 'ZOOM_END', t }]; }
    return [];
  }
}

// FR 3.3, 4.4: one hand pinching. The position is smoothed, so small tracker jitter does not move the image.
export class PanDetector extends GestureDetector {
  constructor() { super(); this.start = null; this.lastTwo = -Infinity; }
  detect(hands, t, { armed, confirming }) {
    const list = pinching(hands), h = list[0];
    if (list.length === 2) this.lastTwo = t;
    // With two hands in view the second one is probably about to pinch as well, so wait a little longer.
    const wait = hands.length > 1 ? 500 : 250;
    if (list.length === 1 && t - this.lastTwo > HOLD_MS + 150 && armed && !confirming && (this.start || t - h.poseSince > wait)) {
      this.seen = t;
      if (!this.start || this.start.id !== h.id) { this.start = { id: h.id, at: h.pinchPoint, pos: h.pinchPoint }; return [{ type: 'PAN_START', t }]; }
      const s = this.start;
      s.pos = s.pos.map((v, i) => v + 0.45 * (h.pinchPoint[i] - v));
      return [{ type: 'PAN', t, value: [s.pos[0] - s.at[0], s.pos[1] - s.at[1]] }];
    }
    if (this.start && (t - this.seen > HOLD_MS || !armed || confirming || list.length === 2)) { this.start = null; return [{ type: 'PAN_END', t }]; }
    return [];
  }
}

// FR 3.4: held for 0.4 seconds, sent once.
export class ThumbDetector extends GestureDetector {
  constructor() { super(); this.sent = false; }
  detect(hands, t) {
    const h = hands.find((x) => x.seen === 'THUMBS_UP' || x.seen === 'THUMBS_DOWN');
    if (!h) { this.sent = false; return []; }
    if (this.sent || h.pose === 'NONE' || t - h.poseSince < 400) return [];
    this.sent = true;
    return [{ type: h.pose, t }];
  }
}

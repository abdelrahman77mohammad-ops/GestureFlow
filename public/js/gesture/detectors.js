// SS1 Gesture Recognition: one class per gesture (FR 3, FR 4).
// Liskov: every child takes the same input and returns a list of events, so GestureManager treats them all alike.
export class GestureDetector {
  detect() { throw new Error('detect() must be written by the child class'); }
}

// FR 3.1, 4.1, 4.2: fast, long, mostly straight and horizontal, at least 600 ms after the last one.
// A fast hand is blurred, and in room light many webcams take only 15 pictures a second. So the hand, or its pose,
// may be missing for some pictures in the middle of a real swipe, and the path must survive that.
const LOST_MS = 350, FASTEST = 45;        // no hand moves more than 45 hand-sizes a second: that is a tracking error
export class SwipeDetector extends GestureDetector {
  constructor(settings) { super(); this.settings = settings; this.paths = new Map(); this.last = -Infinity; this.reported = -Infinity; }
  detect(hands, t) {
    const out = [];
    for (const [id, p] of this.paths) if (t - p.t > LOST_MS) this.paths.delete(id);
    for (const h of hands) {
      let p = this.paths.get(h.id);
      if (h.seen === 'OPEN_PALM') { if (!p) { if (h.pose !== 'OPEN_PALM') continue; this.paths.set(h.id, p = { points: [], t }); } p.open = t; }
      if (!p) continue;
      p.t = t;
      if (['FIST', 'PINCH', 'THUMBS_UP', 'THUMBS_DOWN'].includes(h.pose) || t - p.open > 500) { this.paths.delete(h.id); continue; }
      const q = { t, x: h.center[0], y: h.center[1], size: h.size }, b = p.points.at(-1);
      if (b && Math.hypot(q.x - b.x, q.y - b.y) / q.size / ((t - b.t) / 1000) > FASTEST) p.points = [];
      p.points.push(q);
      while (t - p.points[0].t > 600) p.points.shift();
      const e = this.measure(p, t);
      if (e) out.push(e);
    }
    return out;
  }
  // When the hand was lost for a moment, it must also be seen moving the same way just before or after that.
  // A still hand that disappears and comes back somewhere else is not a swipe.
  sawMovement(points, from, side) {
    let lost = false, moving = false;
    for (let i = Math.max(1, from); i < points.length; i++) {
      const a = points[i - 1], b = points[i], dt = b.t - a.t;
      if (dt > 100) { if (i > from) lost = true; } else if (side * (b.x - a.x) / b.size / (dt / 1000) > 1.5) moving = true;
    }
    return !lost || moving;
  }
  measure(p, t) {
    const b = p.points.at(-1), { swipeSpeed, swipeDistance } = this.settings;
    let best = null;
    for (const [i, a] of p.points.slice(0, -1).entries()) {
      const dt = (b.t - a.t) / 1000, size = (a.size + b.size) / 2, dx = b.x - a.x, dy = b.y - a.y;
      const length = Math.abs(dx) / size, speed = length / dt;
      if (dt < 0.06 || Math.abs(dy) > 0.6 * Math.abs(dx) || length < swipeDistance) continue;
      if (!this.sawMovement(p.points, i, Math.sign(dx))) continue;
      if (!best || speed > best.speed) best = { speed, length, dx };
    }
    if (!best) return null;
    const type = best.dx < 0 ? 'SWIPE_LEFT' : 'SWIPE_RIGHT', value = { speed: +best.speed.toFixed(1), length: +best.length.toFixed(1) };
    if (best.speed < swipeSpeed) {
      if (t - this.reported < 800 || t - this.last < 800) return null;
      this.reported = t;
      return { type: 'IGNORED', of: type, t, value, reason: `Too slow: ${value.speed} hand-sizes/s, needs ${swipeSpeed}` };
    }
    p.points = [p.points.at(-1)];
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

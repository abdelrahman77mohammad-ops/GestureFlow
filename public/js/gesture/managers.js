// SS1 Gesture Recognition: the managers of the class diagram. No camera and no screen here, so the same
// code runs live, in the tests and when a recording is replayed with other thresholds (FR 20.5).
import { HandFrame } from './handFrame.js';
import { SwipeDetector, ZoomDetector, PanDetector, ThumbDetector } from './detectors.js';

export const STABLE_FRAMES = 3;          // FR 4.3

// FR 4.3, 4.5: drops uncertain hands and accepts a pose only after 3 frames in a row. Keeps the same id for the same hand.
export class FilterManager {
  constructor(settings) { this.settings = settings; this.slots = []; this.nextId = 1; }
  accept(frame, aspect) {
    const hands = frame.hands.filter((h) => h.conf * 100 >= this.settings.minTracking).map((h) => ({ h, f: new HandFrame(h, aspect) }))
      // A blurred hand is sometimes found twice in the same place. Only the surer one is kept.
      .filter(({ h, f }, i, all) => !all.some((o, k) => k !== i && Math.hypot(o.f.center[0] - f.center[0], o.f.center[1] - f.center[1]) < 0.6 * f.size && (o.h.conf > h.conf || (o.h.conf === h.conf && k < i))));
    const old = this.slots.filter((s) => frame.t - s.t < 500), taken = new Set(), now = [];
    for (const { h, f } of hands) {
      let best = null;
      for (const s of old) {
        if (taken.has(s)) continue;
        const gap = Math.hypot(s.center[0] - f.center[0], s.center[1] - f.center[1]) / f.size;
        if (gap < 6 && (!best || gap < best.gap)) best = { s, gap };
      }
      if (best) taken.add(best.s);
      const before = best?.s, hand = before?.wasPinch ?  new HandFrame(h, aspect, true) : f;
      hand.id = before?.id ?? this.nextId++; hand.t = frame.t; hand.seen = hand.pose; hand.wasPinch = hand.pose === 'PINCH';
      hand.count = before && before.seen === hand.seen ? before.count + 1 : 1;
      hand.pose = hand.count >= STABLE_FRAMES ? hand.seen : 'NONE';
      hand.poseSince = before && before.seen === hand.seen ? before.poseSince : frame.t;
      now.push(hand);
    }
    this.slots = [...now, ...old.filter((s) => !taken.has(s))];
    return now;
  }
}

// FR 2: standby, arming, armed.
export class ArmingManager {
  constructor(settings) { this.settings = settings; this.armed = false; this.hold = null; this.mustLower = false; this.last = 0; this.progress = 0; }
  isArmed() { return this.armed; }
  state() { return this.armed ? 'ARMED' : this.hold ? 'ARMING' : 'STANDBY'; }
  arm(t) { this.armed = true; this.last = t; this.hold = null; this.progress = 0; this.mustLower = true; }
  disarm() { this.armed = false; this.hold = null; this.progress = 0; this.mustLower = true; }
  noteCommand(t) { this.last = t; }
  secondsLeft(t) { return Math.max(0, this.settings.autoDisarm - (t - this.last) / 1000); }

  // Runs on a timer as well, so it also works when the camera stops.
  tick(t) { if (this.armed && this.secondsLeft(t) === 0) { this.disarm(); return true; } return false; }      // FR 2.4

  update(hands, t) {
    const palm = hands.find((h) => (h.seen === 'OPEN_PALM') && h.tilt <= 35);                                   // FR 2.1, 2.3
    if (!palm) { this.mustLower = false; this.cancelHold(); return null; }                                     // FR 4.6
    if (this.armed || this.mustLower) return null;                                                             // FR 2.5
    if (!this.hold || this.hold.id !== palm.id) {
      if (palm.pose === 'OPEN_PALM') this.hold = { id: palm.id, t, center: palm.center, size: palm.size };
      return null;
    }
    const moved = Math.hypot(palm.center[0] - this.hold.center[0], palm.center[1] - this.hold.center[1]) / this.hold.size;
    if (moved > 0.35) { this.hold = { id: palm.id, t, center: palm.center, size: palm.size }; this.progress = 0; return null; }
    this.progress = Math.min(1, (t - this.hold.t) / (this.settings.armingHold * 1000));
    if (this.progress < 1) return null;
    this.arm(t);
    return { type: 'ARMED', t };
  }
  cancelHold() { this.hold = null; this.progress = 0; }
}

export class GestureManager {
  constructor(settings, aspect = 4 / 3) {
    this.settings = settings; this.aspect = aspect;
    this.filter = new FilterManager(settings); this.arming = new ArmingManager(settings);
    // Open/closed principle: a new gesture is a new detector in this list.
    this.detectors = [new SwipeDetector(settings), new ZoomDetector(), new PanDetector(), new ThumbDetector()];
    this.hands = [];
  }
  // Returns the gestures of this frame. Nothing is carried out here: the safety gate decides.
  process(frame, { confirming = false } = {}) {
    const hands = this.hands = this.filter.accept(frame, this.aspect), events = [];
    if (!confirming) { const e = this.arming.update(hands, frame.t); if (e) events.push(e); }
    const context = { armed: this.arming.isArmed(), confirming, width: this.aspect };
    for (const d of this.detectors) events.push(...d.detect(hands, frame.t, context));
    return events;
  }
}

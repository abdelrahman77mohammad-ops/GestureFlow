// SS1 Gesture Recognition: geometry of one hand (FR 1.2, FR 1.5).
// A frame is { t, hands: [{ side, conf, lm: 21 x [x, y] }] }. x is already mirrored, so "left" is the user's left.
const d = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
export const POSE_NAMES = { OPEN_PALM: 'open palm', FIST: 'fist', PINCH: 'pinch', THUMBS_UP: 'thumbs-up', THUMBS_DOWN: 'thumbs-down', NONE: 'no clear pose' };

export class HandFrame {
  constructor(hand, aspect, wasPinching = false) {
    const p = hand.lm.map(([x, y]) => [x * aspect, y]);       // the same unit in both directions
    this.side = hand.side; this.conf = hand.conf; this.lm = hand.lm;
    this.size = Math.max(d(p[0], p[9]), 1.25 * d(p[5], p[17]), 1e-4);
    const palm = [0, 5, 9, 13, 17];
    this.center = [0, 1].map((k) => palm.reduce((s, i) => s + p[i][k], 0) / palm.length);
    this.swipePoint = [0, 1].map((k) => (this.center[k] + p[12][k]) / 2);      // palm and fingertip together, so a flick of the wrist counts too
    const way = [0, 1].map((k) => (p[9][k] + p[12][k]) / 2 - p[0][k]);
    this.angle = Math.atan2(way[0], -way[1]) * 180 / Math.PI;                       // where the fingers point: 0 = up, minus = left
    this.pinchPoint = [(p[4][0] + p[8][0]) / 2, (p[4][1] + p[8][1]) / 2];
    this.tilt = Math.abs(Math.atan2(p[9][0] - p[0][0], p[0][1] - p[9][1]) * 180 / Math.PI);   // 0 = fingers straight up
    this.pose = this.readPose(p, wasPinching);
  }
  readPose(p, wasPinching) {
    const s = this.size, far = (i) => d(p[i], p[0]);
    const open = [8, 12, 16, 20].map((tip) => far(tip) > far(tip - 2) * 1.12);
    const gap = d(p[4], p[8]) / s;
    if (gap < (wasPinching ? 0.62 : 0.36) && far(8) > far(5) * (wasPinching ? 0.85 : 0.98)) return 'PINCH';            // two limits, so a pinch does not flicker
    if (open.every(Boolean) && gap > 0.45) return 'OPEN_PALM';
    if (!open.some(Boolean)) {
      const up = (p[2][1] - p[4][1]) / s, knuckles = [5, 6, 9, 10].map((i) => p[i][1]);
      if (up > 0.4 && p[4][1] < Math.min(...knuckles) - 0.15 * s) return 'THUMBS_UP';
      if (up < -0.4 && p[4][1] > Math.max(...knuckles) + 0.15 * s) return 'THUMBS_DOWN';
      return 'FIST';
    }
    return 'NONE';
  }
}

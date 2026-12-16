import test from 'node:test';
import assert from 'node:assert/strict';
import { GestureManager } from '../public/js/gesture/managers.js';
import { HandFrame } from '../public/js/gesture/handFrame.js';
import { scoreTrial, susScore, tTestP, analyseStudy, percentile } from '../public/js/evaluation/score.js';
import { readFileSync } from 'node:fs';
import { hand, Player, SETTINGS, ASPECT } from './fakeHand.js';

const player = (over = {}) => new Player(new GestureManager({ ...SETTINGS, ...over }, ASPECT));
const armed = (over) => { const p = player(over); p.hold(1300, hand('OPEN_PALM', 0.5, 0.7)); p.clear(); return p; };
const count = (p, type) => p.types().filter((x) => x === type).length;

test('FR 1.5 every pose is recognised', () => {
  for (const pose of ['OPEN_PALM', 'FIST', 'PINCH', 'THUMBS_UP', 'THUMBS_DOWN']) assert.equal(new HandFrame(hand(pose, 0.5, 0.6), ASPECT).pose, pose);
});
test('FR 2.1 arms after an open palm is held for 1 second, not before', () => {
  const p = player().hold(900, hand('OPEN_PALM', 0.5, 0.7)); assert.equal(p.m.arming.state(), 'ARMING');
  assert.ok(p.m.arming.progress > 0.6 && p.m.arming.progress < 1);                                        // FR 2.2
  p.hold(400, hand('OPEN_PALM', 0.5, 0.7)); assert.equal(p.m.arming.state(), 'ARMED'); assert.equal(count(p, 'ARMED'), 1);
});
test('FR 2.3 a moving or tilted palm does not arm', () => {
  const p = player().move(2000, (k) => hand('OPEN_PALM', 0.2 + 0.5 * k, 0.7)); assert.equal(p.m.arming.isArmed(), false);
  const q = player().hold(2000, hand('OPEN_PALM', 0.5, 0.7, { tilt: 50 })); assert.equal(q.m.arming.isArmed(), false);
});
test('FR 2.4 disarms after 10 seconds without a command', () => {
  const p = armed(), a = p.m.arming; assert.equal(a.tick(a.last + 9900), false); assert.equal(a.tick(a.last + 10000), true); assert.equal(a.isArmed(), false);
});
test('FR 2.5 the palm must be lowered before arming again', () => {
  const p = armed(); p.m.arming.disarm(); p.hold(1500, hand('OPEN_PALM', 0.5, 0.7)); assert.equal(p.m.arming.isArmed(), false);
  p.none(400).hold(1300, hand('OPEN_PALM', 0.5, 0.7)); assert.equal(p.m.arming.isArmed(), true);
});
test('FR 4.6 the hold is cancelled when the hand leaves', () => {
  const p = player().hold(800, hand('OPEN_PALM', 0.5, 0.7)).none(300).hold(800, hand('OPEN_PALM', 0.5, 0.7)); assert.equal(p.m.arming.isArmed(), false);
});
test('FR 3.1 a fast swipe left and right', () => {
  const p = armed(); p.move(230, (k) => hand('OPEN_PALM', 0.7 - 0.4 * k, 0.7)); assert.equal(count(p, 'SWIPE_LEFT'), 1);
  p.hold(900, hand('OPEN_PALM', 0.3, 0.7)).move(230, (k) => hand('OPEN_PALM', 0.3 + 0.4 * k, 0.7)); assert.equal(count(p, 'SWIPE_RIGHT'), 1);
});
test('FR 3.5 the same swipe works for a near and a far hand', () => {
  for (const size of [0.3, 0.12]) { const p = armed(); p.none(300).hold(200, hand('OPEN_PALM', 0.8, 0.7, { size })).move(230, (k) => hand('OPEN_PALM', 0.8 - (2.4 * size / ASPECT) * k, 0.7, { size })); assert.equal(count(p, 'SWIPE_LEFT'), 1, `size ${size}`); }
});
test('FR 4.1 slow, short and diagonal movements are not swipes', () => {
  const slow = armed(); slow.move(1500, (k) => hand('OPEN_PALM', 0.8 - 0.6 * k, 0.7)); assert.equal(count(slow, 'SWIPE_LEFT'), 0);
  const short = armed(); short.move(100, (k) => hand('OPEN_PALM', 0.6 - 0.15 * k, 0.7)).hold(300, hand('OPEN_PALM', 0.45, 0.7)); assert.equal(count(short, 'SWIPE_LEFT'), 0);
  const diagonal = armed(); diagonal.move(230, (k) => hand('OPEN_PALM', 0.7 - 0.35 * k, 0.8 - 0.5 * k)); assert.equal(count(diagonal, 'SWIPE_LEFT'), 0);
});
test('FR 4.1 a hand that jumps from one place to another is not a swipe', () => {
  const p = armed(); p.hold(300, hand('OPEN_PALM', 0.7, 0.7)).hold(300, hand('OPEN_PALM', 0.3, 0.7)); assert.equal(count(p, 'SWIPE_LEFT'), 0);
});
test('FR 3.1 a dark room: the hand is lost on the way and comes back further along', () => {
  const p = armed(); p.hold(300, hand('OPEN_PALM', 0.7, 0.7)).none(250).hold(200, hand('OPEN_PALM', 0.35, 0.72)); assert.equal(count(p, 'SWIPE_LEFT'), 1);
});
test('FR 3.1 the hand leaves the picture at the side it moves to', () => {
  const p = armed(); p.hold(700, hand('OPEN_PALM', 0.28, 0.7)).clear(); p.move(100, (k) => hand('OPEN_PALM', 0.28 - 0.15 * k, 0.7)).none(400); assert.equal(count(p, 'SWIPE_LEFT'), 1);
});
test('FR 3.1 a real swipe with the wrist, from a recording in a dark room with about 8 pictures a second', () => {
  const p = armed(), { angles } = JSON.parse(readFileSync(new URL('./wristSwipe.json', import.meta.url))), t0 = p.t, at = (t) => angles.findLast(([x]) => x <= t)[1];
  for (let t = 0; t < 5800; t += 120) { const a = at(t); p.events.push(...p.m.process({ t: t0 + t, hands: a === null ? [] : [hand('OPEN_PALM', 0.6, 0.7, { size: 0.22, tilt: a })] })); p.m.arming.noteCommand(t0 + t); }
  const s = p.events.filter((e) => e.type.startsWith('SWIPE')).map((e) => `${e.type.slice(6)} ${((e.t - t0) / 1000).toFixed(1)}`); const first = s.filter((x) => Number(x.split(' ')[1]) < 3.8); assert.ok(first.length >= 1 && first.every((x) => x.startsWith('LEFT')), s.join());
});
test('FR 3.1 a real hand that tilts to one side and stays there turns one page each time', () => {
  for (const step of [67, 120]) {
    const p = armed(), { held } = JSON.parse(readFileSync(new URL('./wristSwipe.json', import.meta.url))), t0 = p.t;
    for (let t = 0; t < 11600; t += step) { p.events.push(...p.m.process({ t: t0 + t, hands: [hand('OPEN_PALM', 0.6, 0.7, { size: 0.25, tilt: held.findLast(([x]) => x <= t)[1] })] })); p.m.arming.noteCommand(t0 + t); }
    assert.deepEqual(p.types().filter((x) => x.startsWith('SWIPE')), ['SWIPE_RIGHT', 'SWIPE_LEFT'], `${step} ms`);
  }
});
test('FR 1.1 a hand that is found twice in the same place counts once', () => {
  const p = armed(), w = (a) => [hand('OPEN_PALM', 0.5, 0.7, { tilt: a }), hand('OPEN_PALM', 0.51, 0.7, { tilt: a, conf: 0.8, side: 'Left' })]; p.hold(200, w(0)[0]).move(130, (k) => w(45 * k)).hold(300, w(45)[0]); assert.equal(count(p, 'SWIPE_RIGHT'), 1);
});
test('FR 4.1 turning the hand slowly, or a little, is not a swipe', () => {
  const p = armed(); p.move(1500, (k) => hand('OPEN_PALM', 0.5, 0.7, { tilt: 45 * k })).move(1500, (k) => hand('OPEN_PALM', 0.5, 0.7, { tilt: 45 - 45 * k })).move(120, (k) => hand('OPEN_PALM', 0.5, 0.7, { tilt: 15 * k })); assert.equal(count(p, 'SWIPE_LEFT') + count(p, 'SWIPE_RIGHT'), 0);
});
test('FR 4.2 the way back of the wrist is not a second swipe', () => {
  const p = armed(), w = (a) => hand('OPEN_PALM', 0.5, 0.7, { tilt: a }); p.move(130, (k) => w(-40 * k)).hold(300, w(-40)).move(130, (k) => w(-40 + 55 * k)).hold(800, w(0)); assert.equal(count(p, 'SWIPE_LEFT'), 1); assert.equal(count(p, 'SWIPE_RIGHT'), 0);
});
test('FR 4.1 lowering the hand, or taking it away slowly, is not a swipe', () => {
  const p = armed(); p.move(250, (k) => hand('OPEN_PALM', 0.5, 0.7 + 0.4 * k)).none(600).hold(400, hand('OPEN_PALM', 0.5, 0.7)).move(900, (k) => hand('OPEN_PALM', 0.5 - 0.35 * k, 0.7)).none(600); assert.equal(count(p, 'SWIPE_LEFT') + count(p, 'SWIPE_RIGHT'), 0);
});
test('FR 4.2 a second swipe within 600 ms is ignored with the reason', () => {
  const p = armed(); p.move(230, (k) => hand('OPEN_PALM', 0.7 - 0.4 * k, 0.7)).move(230, (k) => hand('OPEN_PALM', 0.3 + 0.4 * k, 0.7));
  assert.equal(count(p, 'SWIPE_LEFT') + count(p, 'SWIPE_RIGHT'), 1); assert.ok(p.events.some((e) => e.type === 'IGNORED' && /600/.test(e.reason)));
});
test('FR 3.2 zoom in and out with two pinching hands', () => {
  const p = armed(), two = (g) => [hand('PINCH', 0.5 - g, 0.6, { side: 'Left' }), hand('PINCH', 0.5 + g, 0.6)];
  p.hold(300, ...two(0.15)).move(600, (k) => two(0.15 + 0.15 * k)).hold(300, ...two(0.3));
  const z = p.events.filter((e) => e.type === 'ZOOM').at(-1); assert.ok(z.value > 1.8 && z.value < 2.2, String(z.value)); assert.equal(count(p, 'ZOOM_START'), 1);
});
test('FR 3.2 both hands to the right also move the image to the right, and a short loss does not end the zoom', () => {
  const p = armed(), two = (g, c = 0.45) => [hand('PINCH', c - g, 0.6, { side: 'Left' }), hand('PINCH', c + g, 0.6)];
  p.hold(300, ...two(0.12)).move(400, (k) => two(0.12 + 0.08 * k, 0.45 + 0.1 * k)).none(300).hold(300, ...two(0.2, 0.55));
  const z = p.events.filter((e) => e.type === 'ZOOM').at(-1); assert.ok(z.move[0] > 0.1 && Math.abs(z.move[1]) < 0.01, String(z.move)); assert.equal(count(p, 'ZOOM_START'), 1); assert.equal(count(p, 'ZOOM_END'), 0);
  p.none(700); assert.equal(count(p, 'ZOOM_END'), 1); assert.equal(count(p, 'PAN_START'), 0);
});
test('FR 3.1 a swipe is recognised with a slow camera that loses the hand for a moment', () => {
  const p = armed(); let t = p.t; const f = (...h) => { p.events.push(...p.m.process({ t, hands: h })); t += 66; };
  for (let i = 0; i < 6; i++) f(hand('OPEN_PALM', 0.75, 0.7)); f(hand('OPEN_PALM', 0.68, 0.7)); f(); f(); f(hand('OPEN_PALM', 0.32, 0.72)); f(hand('OPEN_PALM', 0.27, 0.72)); assert.equal(count(p, 'SWIPE_LEFT'), 1);
});
test('FR 3.3 pan follows one pinching hand, smoothed', () => {
  const p = armed(); p.hold(400, hand('PINCH', 0.4, 0.6)).move(500, (k) => hand('PINCH', 0.4 + 0.2 * k, 0.6)).hold(400, hand('PINCH', 0.6, 0.6));
  const e = p.events.filter((x) => x.type === 'PAN').at(-1); assert.ok(Math.abs(e.value[0] - 0.2 * ASPECT) < 0.02 && Math.abs(e.value[1]) < 0.01);
});
test('FR 4.4 small tracker jitter is smoothed while panning', () => {
  const p = armed(); let k = 0; p.hold(400, hand('PINCH', 0.5, 0.6)).move(1000, () => hand('PINCH', 0.5 + (k++ % 2 ? 0.01 : -0.01), 0.6));
  const x = p.events.filter((e) => e.type === 'PAN').slice(-10).map((e) => e.value[0]); assert.ok(Math.max(...x) - Math.min(...x) < 0.02 * ASPECT * 0.5);
});
test('FR 3.4 thumbs need 0.4 seconds and are sent once', () => {
  const p = player(); p.options = { confirming: true }; p.hold(300, hand('THUMBS_UP', 0.5, 0.5)).none(300); assert.equal(count(p, 'THUMBS_UP'), 0);
  p.hold(1500, hand('THUMBS_UP', 0.5, 0.5)); assert.equal(count(p, 'THUMBS_UP'), 1); p.none(200).hold(700, hand('THUMBS_DOWN', 0.5, 0.5)); assert.equal(count(p, 'THUMBS_DOWN'), 1);
});
test('FR 4.3 a pose seen in only 2 frames is not accepted', () => {
  const p = armed(); p.hold(67, hand('PINCH', 0.4, 0.6, { side: 'Left' }), hand('PINCH', 0.7, 0.6)).none(300); assert.equal(count(p, 'ZOOM_START'), 0);
});
test('FR 4.5 nothing happens below 60% tracking confidence', () => {
  const p = player().hold(2000, hand('OPEN_PALM', 0.5, 0.7, { conf: 0.55 })); assert.equal(p.m.arming.isArmed(), false);
});
test('FR 21.1 a longer arming hold is used at once', () => {
  const p = player({ armingHold: 1.5 }).hold(1300, hand('OPEN_PALM', 0.5, 0.7)); assert.equal(p.m.arming.isArmed(), false); p.hold(400, hand('OPEN_PALM', 0.5, 0.7)); assert.equal(p.m.arming.isArmed(), true);
});

test('FR 20.2, 20.5 a recorded trial is scored, and replayed with other thresholds', () => {
  const frames = [], steps = [], p = new Player({ process: (f) => { frames.push(f); return []; } }, 0);
  const step = (gesture, act) => { const start = p.t; act(); steps.push({ gesture, start, end: p.t }); };
  const swipe = (dir) => () => { p.hold(300, hand('OPEN_PALM', 0.5 - 0.2 * dir, 0.7)).move(230, (k) => hand('OPEN_PALM', 0.5 - 0.2 * dir + 0.4 * dir * k, 0.7)).none(200); };
  step('ARM', () => p.hold(1400, hand('OPEN_PALM', 0.5, 0.7)));
  step('SWIPE_LEFT', swipe(-1)); step('SWIPE_RIGHT', swipe(1)); step('SWIPE_LEFT', swipe(1));
  step('THUMBS_UP', () => p.hold(800, hand('THUMBS_UP', 0.5, 0.5)));
  step('ZOOM', () => p.hold(200, hand('PINCH', 0.4, 0.6), hand('PINCH', 0.6, 0.6)).move(400, (k) => [hand('PINCH', 0.4 - 0.15 * k, 0.6), hand('PINCH', 0.6 + 0.15 * k, 0.6)]));
  step('PAN', () => p.none(1000)); step('IDLE', () => { p.none(5000); swipe(1)(); });
  const r = scoreTrial({ aspect: ASPECT, steps, frames }, SETTINGS), g = Object.fromEntries(r.gestures.map((x) => [x.name, x]));
  assert.equal(g.Arm.hits, 1); assert.equal(g['Swipe left'].hits, 1); assert.equal(g['Swipe left'].wrong, 1); assert.equal(g['Swipe left'].recall, 50);
  assert.equal(g['Thumbs-up'].hits, 1); assert.equal(g.Zoom.hits, 1); assert.equal(g.Pan.missed, 1);
  assert.ok(r.falsePositives.before > 0); assert.equal(r.falsePositives.after, 0);
  const strict = scoreTrial({ aspect: ASPECT, steps, frames }, { ...SETTINGS, swipeSpeed: 30 }); assert.equal(strict.gestures[1].hits, 0);
});
test('FR 20.3, 20.6 statistics', () => {
  assert.equal(percentile([1, 2, 3, 4], 0.5), 2.5); assert.equal(susScore([5, 1, 5, 1, 5, 1, 5, 1, 5, 1]), 100); assert.equal(susScore(Array(10).fill(3)), 50);
  assert.ok(Math.abs(tTestP(2.776, 4) - 0.05) < 0.0005); assert.ok(Math.abs(tTestP(4.303, 2) - 0.05) < 0.0005); assert.ok(Math.abs(tTestP(12.706, 1) - 0.05) < 0.0005);
  const a = analyseStudy([[10, 20], [12, 20], [11, 24]].map(([x, y], i) => ({ participant: 'P' + i, gestureTimes: Array(5).fill(x), mouseTimes: Array(5).fill(y), sus: Array(10).fill(3) })));
  assert.equal(a.gestureTotal, 55); assert.ok(a.p < 0.05 && a.t < 0);
});

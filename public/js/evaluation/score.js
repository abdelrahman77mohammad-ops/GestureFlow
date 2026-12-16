// SS9 Evaluation Service: scoring of a trial (FR 20.2, 20.3, 20.5) and of the usability study (FR 20.6).
import { GestureManager } from '../gesture/managers.js';

export const GESTURES = {
  ARM: { name: 'Arm', prompt: 'Hold an open palm up, still, for 1 second' },
  SWIPE_LEFT: { name: 'Swipe left', prompt: 'Swipe your open hand to the left' },
  SWIPE_RIGHT: { name: 'Swipe right', prompt: 'Swipe your open hand to the right' },
  THUMBS_UP: { name: 'Thumbs-up', prompt: 'Hold a thumbs-up' },
  ZOOM: { name: 'Zoom', prompt: 'Pinch with both hands and move them apart' },
  PAN: { name: 'Pan', prompt: 'Pinch with one hand and drag' },
};
const round = (x) => (x == null ? null : Math.round(x));
export function percentile(list, q) {
  if (!list?.length) return null;
  const s = [...list].sort((a, b) => a - b), k = (s.length - 1) * q, i = Math.floor(k);
  return s[i] + ((s[i + 1] ?? s[i]) - s[i]) * (k - i);
}

// What a recognised event means for the trial.
function meaning(e) {
  if (e.type === 'ARMED') return 'ARM';
  if (e.type === 'ZOOM') return Math.abs(e.value - 1) > 0.1 ? 'ZOOM' : null;
  if (e.type === 'PAN') return Math.hypot(...e.value) > 0.03 ? 'PAN' : null;
  return ['SWIPE_LEFT', 'SWIPE_RIGHT', 'THUMBS_UP', 'THUMBS_DOWN'].includes(e.type) ? e.type : null;
}

// Runs the saved hand landmarks through the real recogniser, so the same recording can be replayed with other thresholds.
// recording: { aspect, steps: [{ gesture | 'IDLE', start, end }], frames: [{ t, hands }] }
export function scoreTrial(recording, settings, speed = {}) {
  const { steps, frames, aspect } = recording, kinds = Object.keys(GESTURES);
  const seen = steps.map(() => []);
  let before = 0, after = 0, idle = 0, i = 0;
  let main = new GestureManager(settings, aspect), gated = null;      // gated: the real start state, used for idle time
  for (let s = 0; s < steps.length; s++) {
    const step = steps[s], isIdle = step.gesture === 'IDLE';
    main = new GestureManager(settings, aspect);
    gated = isIdle ? new GestureManager(settings, aspect) : null;
    if (isIdle) idle += (step.end - step.start) / 1000;
    while (i < frames.length && frames[i].t < step.start) i++;
    const active = new Set();
    for (; i < frames.length && frames[i].t < step.end; i++) {
      const f = frames[i];
      if (step.gesture !== 'ARM') main.arming.arm(f.t);                // the prompt assumes the system is already armed
      const found = main.process(f, { confirming: step.gesture === 'THUMBS_UP' });
      for (const e of found) {
        if (e.type.endsWith('_END')) active.clear();
        const m = meaning(e);
        if (!m || (['ZOOM', 'PAN'].includes(m) && active.has(m))) continue;
        if (['ZOOM', 'PAN'].includes(m)) active.add(m);
        if (isIdle) { if (!m.startsWith('THUMBS')) before++; } else seen[s].push({ m, t: e.t - step.start });
      }
      if (gated) {
        const armed = gated.arming.isArmed();
        for (const e of gated.process(f)) if (armed && ['SWIPE_LEFT', 'SWIPE_RIGHT', 'ZOOM_START', 'PAN_START'].includes(e.type)) { after++; gated.arming.noteCommand(f.t); }
        gated.arming.tick(f.t);
      }
    }
  }
  const columns = [...kinds, 'THUMBS_DOWN', 'NONE'], label = (k) => (k === 'NONE' ? 'Nothing' : k === 'THUMBS_DOWN' ? 'Thumbs-down' : GESTURES[k].name);
  const matrix = Object.fromEntries(kinds.map((k) => [k, Object.fromEntries(columns.map((c) => [c, 0]))]));
  const gestures = kinds.map((k) => {
    const g = { name: GESTURES[k].name, trials: 0, hits: 0, wrong: 0, missed: 0 }, times = [];
    steps.forEach((step, s) => {
      if (step.gesture !== k) return;
      g.trials++;
      const hit = seen[s].find((x) => x.m === k), got = hit?.m ?? seen[s][0]?.m ?? 'NONE';
      matrix[k][got]++;
      if (hit) { g.hits++; times.push(hit.t); } else if (got === 'NONE') g.missed++; else g.wrong++;
    });
    return { ...g, recall: g.trials ? round(100 * g.hits / g.trials) : null, medianResponse: round(percentile(times, 0.5)) };
  });
  const perHour = (n) => (idle >= 5 ? Math.round(n / idle * 3600 * 10) / 10 : null);
  return {
    gestures, idleSeconds: Math.round(idle), falsePositives: { before: perHour(before), after: perHour(after) },
    confusion: { columns: columns.map(label), rows: kinds.map((k) => ({ name: label(k), values: columns.map((c) => matrix[k][c]) })) },
    speed: { frameMedian: round(percentile(speed.frame, 0.5)), frameP95: round(percentile(speed.frame, 0.95)), commandMedian: round(percentile(speed.command, 0.5)), commandP95: round(percentile(speed.command, 0.95)) },
    thresholds: { ...settings },
  };
}

// ---- usability study ----
export const TASKS = ['Zoom in, then out', 'Swipe to the next image', 'Open lab results', 'Dictate and save a note', 'Switch patient'];
export const SUS = ['I think that I would like to use this system frequently.', 'I found the system unnecessarily complex.', 'I thought the system was easy to use.',
  'I think that I would need the support of a technical person to be able to use this system.', 'I found the various functions in this system were well integrated.',
  'I thought there was too much inconsistency in this system.', 'I would imagine that most people would learn to use this system very quickly.',
  'I found the system very cumbersome to use.', 'I felt very confident using the system.', 'I needed to learn a lot of things before I could get going with this system.'];
export const susScore = (a) => a.reduce((s, x, i) => s + (i % 2 ? 5 - x : x - 1), 0) * 2.5;
const mean = (a) => a.reduce((s, x) => s + x, 0) / a.length;

// Two-sided p-value of Student's t, from the integral of its density.
export function tTestP(t, df) {
  const lnG = (z) => { const c = [76.18009172947146, -86.50532032941677, 24.01409824083091, -1.231739572450155, 0.001208650973866179, -0.000005395239384953]; let y = z, s = 1.000000000190015; for (const k of c) s += k / ++y; const u = z + 5.5; return (z + 0.5) * Math.log(u) - u + Math.log(2.5066282746310005 * s / z); };
  const k = Math.exp(lnG((df + 1) / 2) - lnG(df / 2)) / Math.sqrt(df * Math.PI);
  // x = sqrt(df) * tan(a) turns the long tail into a short interval
  const a = Math.atan(Math.abs(t) / Math.sqrt(df)), n = 2000, h = a / n, f = (u) => Math.cos(u) ** (df - 1);
  let s = f(0) + f(a); for (let i = 1; i < n; i++) s += f(i * h) * (i % 2 ? 4 : 2);
  return Math.min(1, Math.max(0, 1 - 2 * k * Math.sqrt(df) * s * h / 3));
}
export function analyseStudy(rows) {
  if (!rows.length) return null;
  const total = (a) => a.reduce((s, x) => s + x, 0), g = rows.map((r) => total(r.gestureTimes)), m = rows.map((r) => total(r.mouseTimes));
  const diff = g.map((x, i) => x - m[i]), avg = mean(diff), n = rows.length;
  const sd = n > 1 ? Math.sqrt(diff.reduce((s, x) => s + (x - avg) ** 2, 0) / (n - 1)) : 0;
  const t = n > 1 && sd > 0 ? avg / (sd / Math.sqrt(n)) : null;
  return {
    n, tasks: TASKS.map((name, i) => ({ name, gesture: mean(rows.map((r) => r.gestureTimes[i])), mouse: mean(rows.map((r) => r.mouseTimes[i])) })),
    gestureTotal: mean(g), mouseTotal: mean(m), t, df: n - 1, p: t == null ? null : tTestP(t, n - 1), sus: mean(rows.map((r) => susScore(r.sus))),
  };
}

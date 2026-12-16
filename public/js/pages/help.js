// Screen 9: Help and practice mode (FR 22), and the guides (FR 23).
import { h, fill } from '../ui.js';
import { api } from '../api.js';
import { cameraView, inputButtons, voiceBox, stateRing, ringValues, referenceCard } from './parts.js';

export function helpPage(main, engine) {
  const cam = cameraView(engine), inputs = inputButtons(engine), voice = voiceBox(engine), ring = stateRing(), last = h('b', {}), what = h('p', {});
  let count = 0, seen = null;
  const draw = () => {
    inputs.update(); voice.update(); const x = engine.gate.lastPractice;
    if (x && x !== seen) { seen = x; count++; }
    last.textContent = x ? `Last recognised: ${x.label} (${x.source})` : 'Nothing recognised yet'; what.textContent = x ? `Nothing was changed (practice mode). Recognised so far: ${count}.` : 'Try it: hold an open palm, then swipe. Or type "Flow, next image".';
    const n = engine.notice; if (n?.status === 'blocked' && performance.now() < n.until) what.textContent = n.reason;
  };
  const tick = () => ring.set(...ringValues(engine));
  fill(main, h('div.title', {}, h('h1', {}, 'Quick reference'), h('p', {}, 'Say "Flow, help" in the viewer at any time to open this card.'), h('button', { onclick: () => tutorial(engine) }, 'Open the tutorial')), referenceCard(engine),
    h('section.panel.practice', {}, h('div.row.between', {}, h('h2', {}, 'Practice mode'), h('span.pill.wait', {}, '◇ ON')), h('p', {}, 'Gestures and commands are recognised and shown here, but no image, note or record changes.'),
      h('div.practice-grid', {}, cam.el, h('div', {}, ring.el, h('div.last', {}, last, what), inputs.el, voice.el))));
  engine.addEventListener('change', draw); engine.addEventListener('tick', tick); draw(); tick();
  return () => { cam.stop(); engine.removeEventListener('change', draw); engine.removeEventListener('tick', tick); };
}

// FR 22.3
const STEPS = [
  ['Welcome to GestureFlow', 'You control images, results and notes with your hands and your voice. Voice turns on by itself after you log in. Turn on the camera with the button under the camera picture.'],
  ['Hold an open palm for 1 second', 'Keep your fingers up and your hand still. The ring fills, and then the system is Armed. Without this, every gesture is ignored.'],
  ['Swipe, zoom and pan', 'Tilt your open hand to the right for the next image and to the left for the previous one, like turning a page. Pinch with both hands to zoom. Pinch with one hand to move a zoomed image.'],
  ['Say "Flow" first', 'For example: "Flow, open lab results". When the system is Armed you can leave "Flow" out. You can also type the command.'],
  ['Important actions ask first', 'Saving a note, discarding a note and switching patient show a question. Answer with a thumbs-up or "confirm", a thumbs-down or "cancel". No answer means no change.'],
];
export function tutorial(engine) {
  document.querySelector('dialog.tutorial')?.remove();
  let i = 0; const d = h('dialog.tutorial', {}), finish = async () => { d.close(); d.remove(); if (!engine.user.tutorialDone) { engine.user.tutorialDone = true; try { await api.post('/tutorial-done'); } catch { /* shown again next time */ } } };
  const show = () => fill(d, h('small', {}, `Step ${i + 1} of ${STEPS.length}`), h('h2', {}, STEPS[i][0]), h('p', {}, STEPS[i][1]), h('div.steps', {}, STEPS.map((_, k) => h('i', { class: k <= i ? 'on' : '' }))),
    h('div.row.end', {}, h('button', { onclick: finish }, 'Skip'), i ? h('button', { onclick: () => { i--; show(); } }, 'Back') : null, h('button.primary', { onclick: () => { if (i === STEPS.length - 1) finish(); else { i++; show(); } } }, i === STEPS.length - 1 ? 'Start' : 'Next step')));
  d.addEventListener('cancel', (e) => { e.preventDefault(); finish(); }); show(); document.body.append(d); d.showModal();
}

// ---- guides: a small reader for the Markdown files in /docs ----
const GUIDES = [['guide', 'User guide'], ['install', 'Installation guide'], ['api', 'API documentation'], ['architecture', 'Architecture'], ['traceability', 'Requirements and tests']];
export async function docsPage(main) {
  const body = h('article.doc.panel', {}), nav = h('div.row', {});
  const open = async (key) => { for (const b of nav.children) b.setAttribute('aria-pressed', b.dataset.key === key); try { const r = await fetch(`/api/docs/${key}`); if (!r.ok) throw new Error('This guide could not be opened.'); fill(body, markdown(await r.text())); } catch (e) { fill(body, h('p.bad-text', {}, e.message)); } };
  fill(nav, GUIDES.map(([k, t]) => h('button', { 'data-key': k, onclick: () => open(k) }, t)));
  fill(main, h('div.title', {}, h('h1', {}, 'Guides'), nav), body); await open('guide');
}
function inline(s) { return s.split(/(\*\*[^*]+\*\*|`[^`]+`)/).map((x) => x.startsWith('**') ? h('b', {}, x.slice(2, -2)) : x.startsWith('`') ? h('code', {}, x.slice(1, -1)) : x); }
function markdown(text) {
  const out = [], lines = text.split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i], m = /^(#{1,3}) (.+)/.exec(l);
    if (m) out.push(h(`h${m[1].length + 1}`, {}, inline(m[2])));
    else if (l.startsWith('```')) { const code = []; while (!lines[++i]?.startsWith('```') && i < lines.length) code.push(lines[i]); out.push(h('pre', {}, code.join('\n'))); }
    else if (l.startsWith('|')) { const rows = []; for (; lines[i]?.startsWith('|'); i++) rows.push(lines[i].split('|').slice(1, -1).map((c) => c.trim())); i--; out.push(h('div.table-box', {}, h('table', {}, h('thead', {}, h('tr', {}, rows[0].map((c) => h('th', {}, inline(c))))), h('tbody', {}, rows.slice(2).map((r) => h('tr', {}, r.map((c) => h('td', {}, inline(c))))))))); }
    else if (/^(- |\d+\. )/.test(l)) { const num = /^\d/.test(l), items = []; for (; /^(- |\d+\. )/.test(lines[i] ?? ''); i++) items.push(h('li', {}, inline(lines[i].replace(/^(- |\d+\. )/, '')))); i--; out.push(h(num ? 'ol' : 'ul', {}, items)); }
    else if (l.trim()) out.push(h('p', {}, inline(l)));
  }
  return out;
}

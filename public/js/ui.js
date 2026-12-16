// Small helpers to build the page. Text is always added as text, never as HTML.
export function h(tag, attrs = {}, ...children) {
  const [name, ...classes] = tag.split('.'), el = document.createElement(name || 'div');
  if (classes.length) el.className = classes.join(' ');
  for (const [k, v] of Object.entries(attrs ?? {})) {
    if (v === undefined || v === null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'value' || k === 'checked' || k === 'disabled') el[k] = v;
    else if (k === 'class') el.className += ' ' + v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  el.append(...children.flat(9).filter((c) => c !== null && c !== undefined && c !== false));
  return el;
}
export const fill = (el, ...children) => { el.replaceChildren(...children.flat(9).filter((c) => c !== null && c !== undefined && c !== false)); return el; };
export function svg(tag, attrs = {}, ...children) {
  const el = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
  el.append(...children);
  return el;
}
export const time = (iso, seconds = true) => new Date(iso).toLocaleTimeString('en-GB', seconds ? {} : { hour: '2-digit', minute: '2-digit' });
export const dateTime = (iso) => new Date(iso).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' });
export const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

// FR 11.4: a result is shown with a word and a sign, not only with a colour.
const RESULT = { accepted: ['Done', 'ok', '✓'], blocked: ['Blocked', 'warn', '✕'], waiting: ['Waiting', 'wait', '?'], practice: ['Practice', 'info', '◇'] };
export const pill = (text, kind, sign) => h('span.pill', { class: kind }, sign ? h('b', { 'aria-hidden': 'true' }, sign) : null, text);
export const resultPill = (r) => pill(...(RESULT[r] ?? [r, '']));

export function table(head, rows, empty = 'Nothing to show yet.') {
  return h('div.table-box', {}, h('table', {}, h('thead', {}, h('tr', {}, head.map((x) => h('th', {}, x)))),
    h('tbody', {}, rows.length ? rows.map((r) => h('tr', {}, r.map((c) => h('td', {}, c ?? '')))) : h('tr', {}, h('td.muted', { colspan: head.length }, empty)))));
}
export function field(label, input, hint) { return h('label.field', {}, h('span', {}, label), input, hint ? h('small', {}, hint) : null); }
export function message(kind, text) { return h('div.message', { class: kind, role: kind === 'error' ? 'alert' : 'status' }, text); }

export function dialog(title, body, buttons) {
  const d = h('dialog', {}, h('h2', {}, title), body, h('div.row.end', {}, buttons((x) => { d.close(); d.remove(); return x; })));
  d.addEventListener('close', () => d.remove());
  document.body.append(d); d.showModal();
  return d;
}
export const ask = (title, text, yes) => new Promise((ok) => {
  const d = dialog(title, h('p', {}, text), (close) => [h('button', { onclick: () => close() }, 'Cancel'), h('button.primary', { onclick: () => { ok(true); close(); } }, yes)]);
  d.addEventListener('close', () => ok(false));
});

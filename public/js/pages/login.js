// Screen 1: Login (FR 13.1, 13.2)
import { h, fill, field, message } from '../ui.js';
import { api } from '../api.js';

export function loginPage(root, done, text) {
  const user = h('input', { name: 'username', autocomplete: 'username', required: true, autofocus: true }), pass = h('input', { name: 'password', type: 'password', autocomplete: 'current-password', required: true });
  const toggle = h('button.toggle-pass', { type: 'button', 'aria-pressed': 'false', 'aria-label': 'Show password', onclick: () => {
    const show = pass.type === 'password';
    pass.type = show ? 'text' : 'password';
    toggle.textContent = show ? 'Hide' : 'Show';
    toggle.setAttribute('aria-pressed', String(show));
    toggle.setAttribute('aria-label', show ? 'Hide password' : 'Show password');
  } }, 'Show');
  const note = h('div', {}, text ? message('info', text) : null), button = h('button.primary.wide', { type: 'submit' }, 'Log in');
  const form = h('form.login', { onsubmit: async (e) => {
    e.preventDefault(); button.disabled = true; fill(note);
    try { done(await api.post('/login', { username: user.value, password: pass.value })); }
    catch (err) { fill(note, message('error', err.message)); pass.value = ''; pass.focus(); button.disabled = false; }
  } }, h('img', { src: '/images/icon-256.png', alt: '' }), h('h1', {}, 'GestureFlow'), h('p.muted', {}, 'Touchless medical interface (prototype)'),
  field('Username', user), field('Password', h('div.password-wrap', {}, pass, toggle)), note, button,
  h('p.small.muted', {}, 'After 5 failed attempts the account is locked for 15 minutes.'), h('p.small.muted', {}, 'Prototype: simulated data only. Not a clinical tool.'));
  root.append(h('div.login-page', {}, form)); user.focus();
}

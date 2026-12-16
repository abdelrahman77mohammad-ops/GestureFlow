// Screen 5: User management (administrator, FR 13.2 to 13.6)
import { h, fill, table, field, dialog, message, pill, time, ask } from '../ui.js';
import { api } from '../api.js';
const ROLES = { surgeon: 'Surgeon', staff: 'OR staff', admin: 'Administrator' };

export async function usersPage(main, engine) {
  const box = h('div', {}), note = h('div', {});
  const show = (users) => fill(box, table(['Username', 'Full name', 'Role', 'Status', 'Actions'], users.map((u) => [h('b', {}, u.username), u.fullName, ROLES[u.role],
    !u.active ? pill('Deactivated', '', '○') : u.lockedUntil ? pill(`Locked until ${time(u.lockedUntil, false)}`, 'warn', '✕') : pill('Active', 'ok', '✓'),
    h('div.row', {}, h('button', { onclick: () => edit(u) }, 'Edit'), u.lockedUntil ? h('button', { onclick: () => change(u, { unlock: true }) }, 'Unlock') : null,
      u.id === engine.user.id ? h('span.small.muted', {}, 'This is you') : h('button', { onclick: async () => { if (!u.active || await ask('Deactivate this account?', `${u.fullName} will be logged out at once and cannot log in again until you activate the account.`, 'Deactivate')) change(u, { active: !u.active }); } }, u.active ? 'Deactivate' : 'Activate'))])));
  const load = async () => show(await api.get('/users'));
  async function change(u, b) { try { await api.put(`/users/${u.id}`, b); fill(note); await load(); } catch (e) { fill(note, message('error', e.message)); } }
  function edit(u) {
    const name = h('input', { value: u?.username ?? '', disabled: !!u, autocomplete: 'off' }), full = h('input', { value: u?.fullName ?? '', autocomplete: 'off' }), pass = h('input', { type: 'password', autocomplete: 'new-password' }), err = h('div', {});
    const role = h('select', {}, Object.entries(ROLES).map(([k, v]) => h('option', { value: k }, v))); role.value = u?.role ?? 'surgeon';
    dialog(u ? `Edit ${u.username}` : 'Create account', h('div', {}, field('Username', name), field('Full name', full), field('Role', role), field(u ? 'New password' : 'Password', pass, u ? 'Leave it empty to keep the old one.' : 'At least 8 characters.'), err), (close) => [h('button', { onclick: () => close() }, 'Cancel'),
      h('button.primary', { onclick: async () => {
        const b = { fullName: full.value, role: role.value, ...(pass.value || !u ? { password: pass.value } : {}) };
        try { if (u) await api.put(`/users/${u.id}`, b); else await api.post('/users', { ...b, username: name.value }); close(); fill(note); await load(); } catch (e) { fill(err, message('error', e.message)); }
      } }, u ? 'Save changes' : 'Create account')]);
  }
  fill(main, h('div.title', {}, h('h1', {}, 'User accounts'), h('button.primary', { onclick: () => edit(null) }, '+ Create account')), note, box,
    h('div.two', {}, h('section.panel.soft', {}, h('h2', {}, 'Roles and what they can do'), h('p', {}, 'Surgeon: control the viewer, open records, dictate and save notes'), h('p', {}, 'OR staff: follow the surgeon\'s screen and read records, no note saving'), h('p', {}, 'Administrator: accounts, settings, audit trail, evaluation tools and exports')),
      h('section.panel.soft', {}, h('h2', {}, 'Security rules'), h('p', {}, 'Locked for 15 minutes after 5 failed logins'), h('p', {}, 'Logged out after 60 minutes without activity'), h('p', {}, 'Passwords are stored hashed and never shown'))));
  await load(); const timer = setInterval(() => { if (!document.querySelector('dialog')) api.get('/users', true).then(show).catch(() => {}); }, 15e3);
  return () => clearInterval(timer);
}

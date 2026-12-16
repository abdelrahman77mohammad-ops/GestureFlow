// Starts the application: login, navigation for each user type, and the page that is open.
import { h, fill, dialog } from './ui.js';
import { api, whenLoggedOut } from './api.js';
import { Engine } from './engine.js';
import { loginPage } from './pages/login.js';
import { viewerPage } from './pages/viewer.js';
import { cameraPage } from './pages/camera.js';
import { roomPage, recordsPage } from './pages/staff.js';
import { usersPage } from './pages/users.js';
import { auditPage } from './pages/audit.js';
import { evaluationPage } from './pages/evaluation.js';
import { settingsPage } from './pages/settings.js';
import { helpPage, docsPage, tutorial } from './pages/help.js';

const PAGES = {
  viewer: { title: 'Viewer', roles: ['surgeon'], mode: 'viewer', show: viewerPage },
  room: { title: 'Room monitor', roles: ['staff'], mode: 'off', show: roomPage },
  records: { title: 'Patient records', roles: ['staff'], mode: 'off', show: recordsPage },
  users: { title: 'User accounts', roles: ['admin'], mode: 'off', show: usersPage },
  audit: { title: 'Audit trail', roles: ['admin'], mode: 'off', show: auditPage },
  evaluation: { title: 'Evaluation', roles: ['admin'], mode: 'trial', show: evaluationPage },
  settings: { title: 'Settings', roles: ['admin'], mode: 'off', show: settingsPage },
  camera: { title: 'Camera check', roles: ['surgeon', 'staff', 'admin'], mode: 'check', show: cameraPage },
  help: { title: 'Help and practice', roles: ['surgeon', 'staff', 'admin'], mode: 'practice', show: helpPage },
  guides: { title: 'Guides', roles: ['surgeon', 'staff', 'admin'], mode: 'off', show: docsPage },
};
const ROLE = { surgeon: 'Surgeon', staff: 'OR staff', admin: 'Administrator' };
const root = document.getElementById('app');
let engine = null, leave = null, main = null, nav = null, opening = 0;

async function start(user, justLoggedIn = false) {
  engine = new Engine(user);
  if (justLoggedIn) engine.voiceOnAtLogin();
  fill(root, h('div.loading', {}, 'Loading…'));
  try { await engine.load(); } catch (e) { engine.stop(); engine = null; return showLogin(e.message); }
  nav = h('nav', {}, Object.entries(PAGES).filter(([, p]) => p.roles.includes(user.role)).map(([k, p]) => h('a', { href: `#${k}`, 'data-page': k }, p.title)));
  main = h('main', {});
  fill(root, h('header.top', {}, h('div.brand', {}, h('img', { src: '/images/icon-256.png', alt: '' }), 'GestureFlow'), nav,
    h('div.who', {}, h('span', {}, h('b', {}, user.fullName), h('small', {}, ROLE[user.role])), h('button.dark', { onclick: logout }, 'Log out'))), main);
  await route();
  if (!user.tutorialDone) tutorial(engine);
}
async function route() {
  if (!engine) return;
  const allowed = Object.entries(PAGES).filter(([, p]) => p.roles.includes(engine.user.role)), key = location.hash.slice(1);
  const [name, page] = allowed.find(([k]) => k === key) ?? allowed[0], run = ++opening;
  leave?.(); leave = null;
  for (const a of nav.children) a.toggleAttribute('aria-current', a.dataset.page === name);
  document.title = `${page.title} | GestureFlow`;
  main.className = `page-${name}`; fill(main);
  await engine.refreshSettings();
  if (run !== opening || !engine) return;
  engine.setMode(page.mode);
  try { const l = await page.show(main, engine); if (run === opening) leave = l; else l?.(); }
  catch (e) { console.error(e); if (run === opening) fill(main, h('div.message.error', {}, `This page could not be opened. ${e.message}`)); }
}
function close() { opening++; leave?.(); leave = null; engine?.stop(); engine = null; document.querySelectorAll('dialog').forEach((d) => d.remove()); }
async function logout() {
  if (engine.draft) {
    return dialog('You have an unsaved note', h('p', {}, 'The draft is kept, and it opens again when you log in.'), (x) => [h('button', { onclick: () => x() }, 'Stay'), h('button.primary', { onclick: async () => { x(); await engine.keepDraft(); await out(); } }, 'Log out')]);
  }
  return out();
}
async function out() { try { await api.post('/logout'); } catch { /* already logged out */ } close(); showLogin(); }
function showLogin(text) { document.title = 'Log in | GestureFlow'; fill(root); loginPage(root, (user) => { location.hash = ''; start(user, true); }, text); }

whenLoggedOut((text) => { if (engine) { close(); showLogin(text); } });
addEventListener('hashchange', route);
try { await start(await api.get('/me')); } catch (e) { showLogin(e.status === 0 ? e.message : ''); }

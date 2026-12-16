// All calls to the backend go through here.
let onLoggedOut = () => {};
export const whenLoggedOut = (f) => { onLoggedOut = f; };

async function request(method, path, body, background) {
  let r;
  try {
    r = await fetch('/api' + path, { method, credentials: 'same-origin', body: body === undefined ? undefined : JSON.stringify(body),
      headers: { 'X-GestureFlow': '1', ...(body === undefined ? {} : { 'Content-Type': 'application/json' }), ...(background ? { 'X-Background': '1' } : {}) } });
  } catch { throw Object.assign(new Error('The server cannot be reached.'), { status: 0 }); }
  const data = await r.json().catch(() => null);
  if (r.ok) return data;
  const e = Object.assign(new Error(data?.error ?? 'The request failed.'), { status: r.status, data });
  if (r.status === 401 && path !== '/login' && path !== '/me') onLoggedOut(e.message);
  throw e;
}
export const api = {
  get: (p, background) => request('GET', p, undefined, background),
  post: (p, b = {}) => request('POST', p, b),
  put: (p, b, background) => request('PUT', p, b, background),
  del: (p) => request('DELETE', p),
  // Downloads keep the page open, so an error can be shown.
  async download(path, query = {}) {
    const q = new URLSearchParams({ ...query, tz: Intl.DateTimeFormat().resolvedOptions().timeZone });
    const r = await fetch(`/api${path}?${q}`);
    if (!r.ok) throw new Error((await r.json().catch(() => null))?.error ?? 'The file could not be created.');
    const url = URL.createObjectURL(await r.blob()), a = document.createElement('a');
    a.href = url; a.download = /filename="([^"]+)"/.exec(r.headers.get('content-disposition') ?? '')?.[1] ?? 'export';
    a.click(); setTimeout(() => URL.revokeObjectURL(url), 10e3);
    return a.download;
  },
};

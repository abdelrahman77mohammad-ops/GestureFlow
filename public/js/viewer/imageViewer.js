// SS3 Image Viewer (FR 9): one image at a time, zoom, pan, reset and undo.
import { h, fill } from '../ui.js';
export const MIN_ZOOM = 1, MAX_ZOOM = 8;                                          // FR 9.2

export class ImageViewer {
  constructor() {
    this.patient = null; this.images = []; this.view = { index: 0, zoom: 1, x: 0, y: 0 }; this.history = [];
    this.img = h('img', { alt: '', draggable: 'false' });
    this.title = h('div.v-title'); this.zoomText = h('div.v-zoom'); this.who = h('div.v-who'); this.dots = h('div.v-dots');
    this.el = h('div.viewer', {}, this.img, this.title, this.zoomText, this.who, this.dots);
    this.img.addEventListener('load', () => { this.draw(); this.img.style.visibility = ''; });      // never shown before it has its size
    new ResizeObserver(() => this.draw()).observe(this.el);
  }
  load(patient) { this.patient = patient; this.images = patient?.images ?? []; this.history = []; 
    this.ready = this.images.map((x) => Object.assign(new Image(), { src: `/images/${x.file}` }));       // loaded now, so turning a page shows no black moment
    this.view = { index: 0, zoom: 1, x: 0, y: 0 }; this.draw(); }
  get position() { return { index: this.view.index + 1, total: this.images.length }; }
  get text() { return `Image ${this.position.index} of ${this.position.total}`; }

  remember() { this.history.push({ ...this.view }); if (this.history.length > 50) this.history.shift(); }
  go(step) {
    const index = this.view.index + step;
    if (index < 0 || index >= this.images.length) return false;
    this.remember(); this.view = { index, zoom: 1, x: 0, y: 0 }; this.draw(); return true;                        // FR 9.4
  }
  zoomBy(factor) { const z = this.limit(this.view.zoom * factor); if (z === this.view.zoom) return false; this.remember(); this.setZoom(z); return true; }
  limit(z) { return Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, z)); }
  setZoom(z) { const old = this.view.zoom, zoom = this.limit(z); this.view = { ...this.view, zoom, x: this.view.x * zoom / old, y: this.view.y * zoom / old }; this.draw(); }
  setPan(x, y) { this.view = { ...this.view, x, y }; this.draw(); }
  reset() { if (this.view.zoom === 1 && !this.view.x && !this.view.y) return false; this.remember(); this.view = { ...this.view, zoom: 1, x: 0, y: 0 }; this.draw(); return true; }
  undo() { const v = this.history.pop(); if (!v) return false; this.view = v; this.draw(); return true; }          // FR 9.5
  show(view) { this.view = { ...view, index: Math.min(view.index, Math.max(0, this.images.length - 1)) }; this.draw(); }

  draw() {
    const { view, images, patient } = this, image = images[view.index];
    this.img.hidden = !image;
    this.title.textContent = ''; this.zoomText.textContent = image ? `${Math.round(view.zoom * 100)}%` : '';
    if (!image) { fill(this.title, h('b', {}, patient ? 'This patient has no images' : 'No patient is open')); this.who.textContent = ''; fill(this.dots); return; }
    const src = `/images/${image.file}`;
    if (this.img.getAttribute('src') !== src) { this.img.style.visibility = 'hidden'; this.img.src = src; this.img.alt = `${image.title}, ${patient.name}`; }
    fill(this.title, h('b', {}, image.title), h('span', {}, this.text));                                           // FR 9.1
    this.who.textContent = `${patient.name}   MRN ${patient.mrn}`;                                                 // FR 10.2
    fill(this.dots, images.map((x, i) => h('i', { class: i === view.index ? 'on' : '' })));
    const W = this.el.clientWidth, H = this.el.clientHeight, iw = this.img.naturalWidth, ih = this.img.naturalHeight;
    if (!W || !iw) return;
    const fit = Math.min(W / iw, H / ih), w = iw * fit, hh = ih * fit;
    const mx = Math.max(0, (w * view.zoom - W) / 2) / H, my = Math.max(0, (hh * view.zoom - H) / 2) / H;           // FR 9.3, in parts of the viewer height
    view.x = Math.min(mx, Math.max(-mx, view.x)); view.y = Math.min(my, Math.max(-my, view.y));
    Object.assign(this.img.style, { width: `${w}px`, height: `${hh}px`, transform: `translate(-50%,-50%) translate(${view.x * H}px,${view.y * H}px) scale(${view.zoom})` });
  }
}

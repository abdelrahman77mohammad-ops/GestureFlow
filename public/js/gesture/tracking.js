// SS1 Gesture Recognition: the webcam and the hand-landmark model (FR 1).
// Everything runs on this computer. No picture is stored and none is sent anywhere (FR 1.6, NFR 3).
const WHY = { NotAllowedError: 'Camera permission was refused.', NotFoundError: 'No camera was found.', NotReadableError: 'Another program is using the camera.', OverconstrainedError: 'This camera is not supported.' };
const BONES = [[0, 1], [1, 2], [2, 3], [3, 4], [0, 5], [5, 6], [6, 7], [7, 8], [5, 9], [9, 10], [10, 11], [11, 12], [9, 13], [13, 14], [14, 15], [15, 16], [13, 17], [17, 18], [18, 19], [19, 20], [0, 17]];
let model;                                        // loaded once

async function loadModel() {
  const { FilesetResolver, HandLandmarker } = await import('/vendor/mediapipe/vision_bundle.mjs');
  const files = await FilesetResolver.forVisionTasks('/vendor/mediapipe/wasm');
  const make = (delegate) => HandLandmarker.createFromOptions(files, { baseOptions: { modelAssetPath: '/vendor/hand_landmarker.task', delegate }, runningMode: 'VIDEO', numHands: 2, minHandPresenceConfidence: 0.4, minTrackingConfidence: 0.3 });
  try { return await make('GPU'); } catch { return make('CPU'); }
}

export class TrackingManager {
  constructor({ onFrame, onState }) {
    this.onFrame = onFrame; this.onState = onState; this.state = 'off'; this.reason = ''; this.aspect = 4 / 3;
    this.video = Object.assign(document.createElement('video'), { muted: true, playsInline: true });
    this.frameTimes = []; this.frame = null; this.fps = 0; this.run = 0;
  }
  set(state, reason = '') { this.state = state; this.reason = reason; this.onState(); }

  async start() {
    if (this.state === 'on' || this.state === 'starting') return;
    const run = ++this.run;
    this.set('starting');
    try {
      if (!navigator.mediaDevices?.getUserMedia) throw Object.assign(new Error(), { name: 'NotFoundError' });
      const stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 30 }, facingMode: 'user' } });
      if (run !== this.run) { stream.getTracks().forEach((t) => t.stop()); return; }
      this.stream = stream; this.video.srcObject = stream;
      stream.getVideoTracks()[0].addEventListener('ended', () => { if (run === this.run) { this.stop(); this.set('unavailable', 'The camera was disconnected.'); } });
      await this.video.play();
      model ??= loadModel().catch((e) => { model = null; throw Object.assign(e, { name: 'ModelError' }); });
      const landmarker = await model;
      if (run !== this.run) return;
      this.aspect = this.video.videoWidth / this.video.videoHeight || 4 / 3;
      this.set('on');
      this.loop(landmarker, run);
    } catch (e) {
      if (run !== this.run) return;
      this.stop();
      this.set('unavailable', WHY[e.name] ?? (e.name === 'ModelError' ? 'The hand-tracking model could not be loaded.' : 'The camera could not be started.'));
    }
  }
  stop() {
    this.run++;
    this.stream?.getTracks().forEach((t) => t.stop());
    this.stream = null; this.video.srcObject = null; this.frame = null;
    this.set('off');
  }
  loop(landmarker, run) {
    this.seen = 0; this.lastFrame = 0; this.fps = 30;
    const next = () => this.video.requestVideoFrameCallback ? this.video.requestVideoFrameCallback(step) : requestAnimationFrame((t) => step(t));
    const step = (now, meta) => {
      if (run !== this.run) return;
      const t = performance.now();
      if (this.lastFrame) this.fps += 0.08 * (1000 / Math.max(1, t - this.lastFrame) - this.fps);
      this.lastFrame = t;
      try {
        const r = landmarker.detectForVideo(this.video, t);
        const r4 = (x) => Math.round(x * 1e4) / 1e4;
        const hands = r.landmarks.map((lm, i) => ({ side: r.handedness[i][0].categoryName === 'Left' ? 'Right' : 'Left', conf: r4(r.handedness[i][0].score), lm: lm.map((p) => [r4(1 - p.x), r4(p.y)]) }));
        this.frame = { t, hands };
        if (++this.seen > 10) this.frameTimes.push(performance.now() - t);      // the first frames also load the model
        if (this.frameTimes.length > 900) this.frameTimes.shift();
        this.onFrame(this.frame, Math.min(meta?.captureTime ?? t, t));
      } catch (e) { console.error(e); }
      next();
    };
    next();
  }

  // FR 1.4: mirrored preview with the hand skeleton.
  draw(canvas, minConfidence) {
    const w = canvas.width = canvas.clientWidth * devicePixelRatio, hh = canvas.height = canvas.clientHeight * devicePixelRatio, c = canvas.getContext('2d');
    c.fillStyle = '#0b0d0e'; c.fillRect(0, 0, w, hh);
    if (this.state !== 'on') return;
    const k = Math.min(w / this.aspect, hh), vw = k * this.aspect, ox = (w - vw) / 2, oy = (hh - k) / 2;
    c.save(); c.globalAlpha = 0.6; c.translate(ox + vw, oy); c.scale(-1, 1); c.drawImage(this.video, 0, 0, vw, k); c.restore();
    for (const hand of this.frame?.hands ?? []) {
      const good = hand.conf * 100 >= minConfidence, p = hand.lm.map(([x, y]) => [ox + x * vw, oy + y * k]);
      c.strokeStyle = good ? '#1fd1bd' : '#e0a030'; c.fillStyle = '#fff'; c.lineWidth = 2.5 * devicePixelRatio;
      c.beginPath(); for (const [a, b] of BONES) { c.moveTo(...p[a]); c.lineTo(...p[b]); } c.stroke();
      for (const [x, y] of p) { c.beginPath(); c.arc(x, y, 3 * devicePixelRatio, 0, 7); c.fill(); }
    }
  }
}

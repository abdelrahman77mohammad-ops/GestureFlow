// SS2 Speech Recognition: the microphone and the speech service of the browser (FR 5).
const WHY = { 'not-allowed': 'Microphone permission was refused.', 'service-not-allowed': 'The speech service is not allowed in this browser.', 'audio-capture': 'No microphone was found.', network: 'The speech service needs an internet connection.', 'language-not-supported': 'English speech is not supported here.' };

export class CaptureManager {
  constructor({ onPhrase, onState }) { this.onPhrase = onPhrase; this.onState = onState; this.state = 'off'; this.reason = ''; this.failures = 0; }
  set(state, reason = '') { this.state = state; this.reason = reason; this.onState(); }

  start() {
    if (this.state === 'listening') return;
    const Service = window.SpeechRecognition ?? window.webkitSpeechRecognition;
    if (!Service) return this.set('unavailable', 'This browser has no speech service. Use Edge or Chrome, or type the command.');
    this.wanted = true; this.failures = 0; this.open(Service);
  }
  open(Service) {
    const s = this.service = new Service();
    Object.assign(s, { lang: 'en-US', continuous: true, interimResults: false, maxAlternatives: 1 });
    s.onstart = () => { if (s === this.service) this.set('listening'); };
    s.onresult = (e) => {
      if (s !== this.service) return;
      this.failures = 0;
      for (let i = e.resultIndex; i < e.results.length; i++) {
        if (!e.results[i].isFinal) continue;
        const a = e.results[i][0];
        if (a.transcript.trim()) this.onPhrase({ text: a.transcript.trim(), confidence: a.confidence > 0 ? Math.round(a.confidence * 100) : null });   // FR 5.3
      }
    };
    s.onerror = (e) => {
      if (s !== this.service || ['no-speech', 'aborted'].includes(e.error)) return;
      if (e.error === 'network' && ++this.failures < 4) return;            // try again a few times
      this.wanted = false; this.set('unavailable', WHY[e.error] ?? 'The microphone stopped working.');
    };
    // The service closes by itself after a silence, so it is opened again while voice control is on.
    s.onend = () => { if (s === this.service && this.wanted) setTimeout(() => { if (s === this.service && this.wanted) this.open(Service); }, 250 * (1 + this.failures * 4)); };
    try { s.start(); } catch { this.wanted = false; this.set('unavailable', 'The microphone could not be started.'); }
  }
  stop() { this.wanted = false; const s = this.service; this.service = null; try { s?.abort(); } catch { /* already closed */ } this.set('off'); }
}

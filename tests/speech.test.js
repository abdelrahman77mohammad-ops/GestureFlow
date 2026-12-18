import test from 'node:test';
import assert from 'node:assert/strict';
import { CaptureManager } from '../public/js/speech/capture.js';
import { CommandManager, MIN_SIMILARITY, normalise, similarity, sentence, readDictation } from '../public/js/speech/grammar.js';
import { VOICE_COMMANDS, PATIENTS } from '../server/seed.js';

const voice = new CommandManager(VOICE_COMMANDS.map(([phrase, command]) => ({ phrase, command })), () => PATIENTS);

// Minimal fake for the browser's SpeechRecognition API so CaptureManager can be tested in Node.
function withFakeSpeech(fn) {
  const prev = globalThis.window;
  const instances = [];
  class FakeSpeechRecognition {
    constructor() { instances.push(this); }
    start() { this.started = true; this.onstart?.(); }
    abort() { this.aborted = true; }
  }
  globalThis.window = { SpeechRecognition: FakeSpeechRecognition };
  try { return fn(instances); }
  finally {
    if (prev === undefined) delete globalThis.window;
    else globalThis.window = prev;
  }
}

test('FR 5.1, 5.4, 5.5 CaptureManager starts listening, stops cleanly, and reports unavailable browsers', () => {
  const states = [];
  withFakeSpeech((instances) => {
    const mic = new CaptureManager({ onPhrase: () => {}, onState: () => states.push(mic.state) });
    assert.equal(mic.state, 'off');
    mic.start();
    assert.equal(mic.state, 'listening');
    assert.equal(instances.length, 1);
    assert.equal(instances[0].lang, 'en-US');
    assert.equal(instances[0].continuous, true);

    mic.stop();
    assert.equal(mic.state, 'off');
    assert.equal(instances[0].aborted, true);
    assert.deepEqual(states, ['listening', 'off']);
  });

  const prev = globalThis.window;
  globalThis.window = {};
  try {
    const mic = new CaptureManager({ onPhrase: () => {}, onState: () => {} });
    mic.start();
    assert.equal(mic.state, 'unavailable');
    assert.match(mic.reason, /no speech service/i);
  } finally {
    if (prev === undefined) delete globalThis.window;
    else globalThis.window = prev;
  }
});

test('FR 5.3 CaptureManager reports speech confidence 0-100% or null when browser omits it', () => {
  const heard = [];
  withFakeSpeech((instances) => {
    const mic = new CaptureManager({ onPhrase: (p) => heard.push(p), onState: () => {} });
    mic.start();
    const s = instances[0];
    s.onresult({
      resultIndex: 0,
      results: [
        Object.assign([{ transcript: '  Flow, next image  ', confidence: 0.864 }], { isFinal: true }),
        Object.assign([{ transcript: 'interim text', confidence: 0.9 }], { isFinal: false }),
        Object.assign([{ transcript: 'zoom in', confidence: 0 }], { isFinal: true }),
      ],
    });
    mic.stop();
  });

  assert.deepEqual(heard, [
    { text: 'Flow, next image', confidence: 86 },
    { text: 'zoom in', confidence: null },
  ]);
});

test('FR 5.4 CaptureManager handles permission and hardware errors without stopping on no-speech', () => {
  withFakeSpeech((instances) => {
    const mic = new CaptureManager({ onPhrase: () => {}, onState: () => {} });
    mic.start();
    const s = instances[0];

    s.onerror({ error: 'no-speech' });
    assert.equal(mic.state, 'listening');

    s.onerror({ error: 'not-allowed' });
    assert.equal(mic.state, 'unavailable');
    assert.match(mic.reason, /permission was refused/i);
    mic.stop();
  });
});

test('FR 6.1, 6.2, 6.3, 6.5 wake word variants, similarity threshold and standby', () => {
  assert.equal(normalise('  Flów,  Next-Image! '), 'flow next image');
  assert.ok(similarity('open lab result', 'open lab results') >= MIN_SIMILARITY);

  for (const phrase of ['Flow, zoom in', 'Hey Flow, zoom in', 'OK flow zoom in', 'floor zoom in']) {
    const r = voice.parse(phrase);
    assert.equal(r.name, 'zoomIn', phrase);
    assert.equal(r.wake, true, phrase);
  }

  assert.equal(voice.parse('Flow, previous').name, 'previousImage');
  assert.equal(voice.parse('Flow, make it bigger').name, 'zoomIn');
  assert.equal(voice.parse('Flow, make it smaller').name, 'zoomOut');

  assert.equal(voice.parse('standby').name, 'standby');
  assert.equal(voice.parse('Flow, stand by').name, 'standby');
  assert.equal(voice.parse('Flow').error, 'No matching command. Nothing happened.');
  assert.equal(voice.parse('   ').error, 'No matching command. Nothing happened.');
});

test('FR 7.1, 7.2, 7.4 sentence formatting and dictation rules', () => {
  assert.equal(sentence(''), '');
  assert.equal(sentence('  patient   tolerated procedure well '), 'Patient tolerated procedure well.');
  assert.equal(sentence('Already punctuated!'), 'Already punctuated!');
  assert.equal(sentence('Any bleeding?'), 'Any bleeding?');

  assert.deepEqual(readDictation('Flow, end note'), { text: '', end: true });
  assert.deepEqual(readDictation('zoom in'), { text: 'Zoom in.', end: false });
  assert.deepEqual(readDictation('clear margins noted, end note.'), { text: 'Clear margins noted.', end: true });
});

test('FR 6.4, 8.2, 8.4 patient matching edge cases and unmatched speech', () => {
  assert.equal(voice.parse('switch to Mona Ibrahim').value, '41350');
  assert.match(voice.parse('switch to Ahmed').error, /could be Ahmed/);
  assert.match(voice.parse('switch to Unknown Person').error, /No patient/);
  assert.equal(voice.parse('random hallway conversation').error, 'No matching command. Nothing happened.');
});

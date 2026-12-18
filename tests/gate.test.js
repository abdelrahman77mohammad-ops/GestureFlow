import test from 'node:test';
import assert from 'node:assert/strict';
import { CommandManager, sentence, readDictation } from '../public/js/speech/grammar.js';
import { SafetyGate } from '../public/js/gate/safetyGate.js';
import { ArmingManager } from '../public/js/gesture/managers.js';
import { VOICE_COMMANDS, PATIENTS } from '../server/seed.js';
import { SETTINGS } from './fakeHand.js';

const voice = new CommandManager(VOICE_COMMANDS.map(([phrase, command]) => ({ phrase, command })), () => PATIENTS);

test('FR 6.1, 6.2, 6.3 commands, the wake word and small differences', () => {
  assert.deepEqual([voice.parse('Flow, next image').name, voice.parse('Flow, next image').wake], ['nextImage', true]);
  assert.deepEqual([voice.parse('zoom in').name, voice.parse('zoom in').wake], ['zoomIn', false]);
  assert.equal(voice.parse('flow open lab result').name, 'openLabs'); assert.equal(voice.parse('Flow next patient').name, undefined);
  assert.equal(voice.parse('the patient is stable now').error, 'No matching command. Nothing happened.');
});
test('FR 6.4, 8.4 a patient by name, and refusal when two names are close', () => {
  assert.equal(voice.parse('Flow, switch to Ahmed Hassan').value, '40877'); assert.equal(voice.parse('switch to Mona Ibrahim').value, '41350'); assert.equal(voice.parse('flow switch to Sara').value, '40213');
  assert.equal(voice.parse('switch to Ahmad Hassan').value, '40877'); assert.match(voice.parse('switch to Ahmed').error, /could be Ahmed/); assert.match(voice.parse('switch to Tarek Fouad').error, /No patient/);
});
test('FR 6.4 natural ways to ask for a patient', () => {
  for (const t of ['Flow, open Sara Mahmoud', 'flow open sara', "Flow open Sara's file", 'Flow, open the file of Sarah Mahmood', 'Flow, show patient Sara', 'Flow go to Sara Mahmoud', 'Flow, Sara Mahmoud', 'floor open Sara']) { const r = voice.parse(t); assert.equal(r.value, '40213', t); assert.ok(r.wake, t); }
  assert.equal(voice.parse('flow open Ahmed Samir').value, '41022'); assert.equal(voice.parse('flow open Mona').value, '41350');
  assert.match(voice.parse('flow open Ahmed').error, /could be Ahmed/); assert.match(voice.parse('flow open Ahmed Mohamed').error, /could be Ahmed/);
  const weak = voice.parse('flow open Sara Mohamed'); assert.equal(weak.value, '40213'); assert.equal(weak.weak, true);
  assert.equal(voice.parse('flow open lab result').name, 'openLabs'); assert.equal(voice.parse('flow open note').name, 'openNotes'); assert.equal(voice.parse('flow show lab results').name, 'openLabs'); assert.equal(voice.parse('the family is here').name, undefined);
});
test('FR 7.1, 7.2, 7.4 dictation text', () => {
  assert.equal(sentence('no new pleural effusion'), 'No new pleural effusion.'); assert.deepEqual(readDictation('next image'), { text: 'Next image.', end: false });
  assert.deepEqual(readDictation('End note.'), { text: '', end: true }); assert.deepEqual(readDictation('discard note'), { text: 'Discard note.', end: false });
  assert.deepEqual(readDictation('the mass looks stable end note'), { text: 'The mass looks stable.', end: true });
});

function setup() {
  let t = 0; const s = { patient: PATIENTS[0], draft: null, ran: [], log: [] }, settings = { ...SETTINGS }, arming = new ArmingManager(settings);
  const gate = new SafetyGate({ settings, arming, now: () => t, log: (e) => s.log.push(e), world: {
    patients: () => PATIENTS, patient: () => s.patient, draft: () => s.draft,
    run: async (n) => { s.ran.push(n); return { ok: true }; }, switchPatient: async (mrn) => { s.patient = PATIENTS.find((p) => p.mrn === mrn); return { ok: true }; },
    saveNote: async () => { if (s.fail) throw new Error('Not saved. The draft is kept.'); s.saved = s.draft; s.draft = null; return { ok: true, logged: true }; }, discardNote: async () => { s.draft = null; return { ok: true }; } } });
  return { gate, s, arming, go: (ms) => { t += ms; return gate.tick(); }, arm: () => arming.arm(t) };
}
const G = (name, value) => ({ name, value, source: 'gesture' }), V = (name, value, wake = true) => ({ name, value, wake, source: 'voice' }), M = (name, value) => ({ name, value, source: 'mouse' });

test('FR 2.1, 6.2, 19.1, 19.2 gestures need arming, voice needs arming or the wake word', async () => {
  const x = setup(); assert.equal((await x.gate.submit(G('nextImage'))).status, 'blocked'); assert.equal((await x.gate.submit(V('nextImage', null, false))).status, 'blocked'); assert.equal(x.s.ran.length, 0);
  assert.equal((await x.gate.submit(V('nextImage'))).status, 'accepted'); x.arm(); assert.equal((await x.gate.submit(G('nextImage'))).status, 'accepted'); assert.equal((await x.gate.submit(V('nextImage', null, false))).status, 'accepted');
  assert.deepEqual(x.s.ran, ['nextImage', 'nextImage', 'nextImage']); assert.ok(x.s.log.every((e) => e.result && e.source && e.command));
});
test('FR 17.1, 17.2, 17.5 switching asks first and names the patient', async () => {
  const x = setup(); assert.equal((await x.gate.submit(V('switchPatient', '40877'))).status, 'waiting'); assert.match(x.gate.pending.text, /Ahmed Hassan, MRN 40877/); assert.equal(x.s.patient.mrn, '40213');
  await x.gate.submit(G('cancel')); assert.equal(x.s.patient.mrn, '40213'); await x.gate.submit(M('switchPatient', '40877')); await x.gate.submit(G('confirm')); assert.equal(x.s.patient.mrn, '40877');
});
test('FR 18 a name that was not heard clearly is always confirmed, even for the first patient', async () => {
  const x = setup(); x.s.patient = null; const r = await x.gate.submit({ ...V('switchPatient', '40213'), weak: true }); assert.equal(r.status, 'waiting'); assert.equal(x.s.patient, null); await x.gate.submit(V('confirm')); assert.equal(x.s.patient.mrn, '40213');
});
test('FR 17.3 the question expires after 8 seconds and nothing changes', async () => {
  const x = setup(); await x.gate.submit(V('switchPatient', '40877')); x.go(7900); assert.equal(x.gate.state(), 'CONFIRM'); assert.equal(x.go(200).status, 'blocked'); assert.equal(x.gate.state(), 'STANDBY'); assert.equal(x.s.patient.mrn, '40213');
});
test('FR 17.4 every other command is rejected while a question is open', async () => {
  const x = setup(); x.arm(); await x.gate.submit(V('switchPatient', '40877')); for (const c of [G('nextImage'), V('nextImage'), M('switchPatient', '41350'), V('standby')]) assert.equal((await x.gate.submit(c)).status, 'blocked'); assert.equal(x.s.ran.length, 0);
});
test('FR 18.1, 18.3, 18.4, 18.5 unsafe switches are refused for every input', async () => {
  const x = setup(); x.arm(); assert.match((await x.gate.submit(V('switchPatient', '40213'))).reason, /already open/); x.s.draft = { mrn: '40213', text: 'Stable.' };
  for (const c of [G, V, M]) { const r = await x.gate.submit(c('switchPatient', '40877')); assert.equal(r.status, 'blocked'); assert.match(r.reason, /unsaved note/); } assert.deepEqual(x.s.draft, { mrn: '40213', text: 'Stable.' });
});
test('FR 18.2 a draft of another patient cannot be saved', async () => {
  const x = setup(); x.s.draft = { mrn: '40877', text: 'Stable.' }; assert.match((await x.gate.submit(M('saveNote'))).reason, /different patient/);
});
test('FR 15.6 a failed save keeps the draft', async () => {
  const x = setup(); x.s.draft = { mrn: '40213', text: 'Stable.' }; x.s.fail = true; await x.gate.submit(M('saveNote')); const r = await x.gate.submit(M('confirm')); assert.equal(r.status, 'blocked'); assert.match(r.reason, /draft is kept/); assert.ok(x.s.draft);
});
test('FR 22.2 practice mode changes nothing and logs nothing', async () => {
  const x = setup(); x.gate.setPractice(true); assert.equal((await x.gate.submit(V('switchPatient', '40877'))).status, 'practice'); await x.gate.submit(G('nextImage')); assert.equal(x.s.patient.mrn, '40213'); assert.equal(x.s.log.length, 0); assert.equal(x.s.ran.length, 0);
});
test('FR 2.4 the auto-disarm time does not run while a question is open', async () => {
  const x = setup(); x.arm(); x.go(5000); await x.gate.submit(V('switchPatient', '40877')); x.go(7000); await x.gate.submit(V('cancel')); x.go(9000); assert.equal(x.arming.isArmed(), true); x.go(1500); assert.equal(x.arming.isArmed(), false);
});
test('FR 6.5 standby turns gesture control off', async () => { const x = setup(); x.arm(); await x.gate.submit(V('standby', null, false)); assert.equal(x.arming.isArmed(), false); });
test('FR 15 discarding a note asks first', async () => {
  const x = setup(); x.s.draft = { mrn: '40213', text: 'Stable.' };
  assert.equal((await x.gate.submit(V('discardNote'))).status, 'waiting'); await x.gate.submit(G('cancel')); assert.ok(x.s.draft);
  await x.gate.submit(V('discardNote')); await x.gate.submit(G('confirm')); assert.equal(x.s.draft, null);
});
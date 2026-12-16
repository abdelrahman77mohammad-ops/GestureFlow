// SS2 Speech Recognition: from text to a command (FR 6, FR 8). No microphone here, so it can be tested alone.
export const MIN_SIMILARITY = 0.78;       // FR 6.3
export const NAME_MARGIN = 0.12;          // FR 8.4: two names closer than this are "almost equally similar"

export const normalise = (s) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();

export function distance(a, b) {          // Levenshtein
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    row = next;
  }
  return row[b.length];
}
export const similarity = (a, b) => (a || b ? 1 - distance(a, b) / Math.max(a.length, b.length) : 0);

// Every matcher answers match(text) with a command, an error, or null when it has nothing to say.
export class CommandMatcher { match() { throw new Error('match() must be written by the child class'); } }

export class ExactMatcher extends CommandMatcher {
  constructor(phrases) { super(); this.phrases = new Map(phrases.map((p) => [p.phrase, p.command])); }
  match(text) { const name = this.phrases.get(text); return name ? { name, similarity: 1 } : null; }
}

// "switch to Sara Mahmoud", "open Sara", "open the file of Ahmed Hassan", "Ahmed Hassan's record", or only the full name.
export class PatientMatcher extends CommandMatcher {
  constructor(getPatients) { super(); this.getPatients = getPatients; }
  match(text) {
    const m = /^(?:(switch|switched|switching|change|changed|go|move) (?:to|two|too|2) |(?:open|opened|show|select|choose|bring up|load) )?(.+)$/.exec(text);
    const sure = !!m[1], asked = sure || m[0] !== m[2];        // sure: only a patient can follow "switch to"
    const said = m[2].replace(/\b(?:the|patients?|files?|records?|charts?|folder|of|for|s|mr|mrs|miss|please)\b/g, ' ').replace(/\s+/g, ' ').trim();
    if (!said) return null;
    const first = said.split(' ')[0], one = !said.includes(' ');
    const list = this.getPatients().map((p) => {
      const full = normalise(p.name), parts = full.split(' ');
      return { p, exact: said === full, full: similarity(said, full), first: similarity(first, parts[0]), any: Math.max(...parts.map((x) => similarity(said, x))) };
    });
    const score = (x) => (one && asked ? Math.max(x.full, x.any) : x.full);
    const [a, b] = [...list].sort((x, y) => score(y) - score(x));
    const pick = (x, weak) => ({ name: 'switchPatient', value: x.p.mrn, label: x.p.name, similarity: score(x), weak });
    const unclear = (x, y) => ({ error: `"${said}" could be ${x.p.name} or ${y.p.name}. Say the full name.` });
    if (a && score(a) >= (asked ? 0.7 : MIN_SIMILARITY)) {
      if (!a.exact && b && score(a) - score(b) < NAME_MARGIN) return unclear(a, b);                                  // FR 8.4
      return pick(a, score(a) < 0.85);
    }
    // The family name was not heard well. If only one patient has this first name, the app may offer that patient, but it always asks first.
    const same = asked && !one ? list.filter((x) => x.first >= 0.75) : [];
    if (same.length > 1) return unclear(same[0], same[1]);
    if (same.length === 1) return pick(same[0], true);
    return sure ? { error: `No patient on today's list sounds like "${said}".` } : null;
  }
}

export class SimilarMatcher extends CommandMatcher {
  constructor(phrases) { super(); this.phrases = phrases; }
  match(text) {
    let best = null;
    for (const p of this.phrases) { const s = similarity(text, p.phrase); if (!best || s > best.similarity) best = { name: p.command, phrase: p.phrase, similarity: s }; }
    return best && best.similarity >= MIN_SIMILARITY ? best : null;
  }
}

const WAKE = /^(?:hey |ok |okay )?(?:flow|flo|floe|flows|flowe|floor|flew|flu|float|follow)\b ?/;   // FR 6.2, with the usual mishearings of "Flow"

export class CommandManager {
  constructor(phrases, getPatients) { this.matchers = [new ExactMatcher(phrases), new PatientMatcher(getPatients), new SimilarMatcher(phrases)]; }
  parse(heard) {
    const text = normalise(heard), wake = WAKE.test(text), rest = text.replace(WAKE, '');
    for (const m of this.matchers) { const r = rest && m.match(rest); if (r) return { wake, ...r }; }
    return { wake, error: 'No matching command. Nothing happened.' };
  }
}

// FR 7.2: a capital letter and a full stop.
export function sentence(text) {
  const s = text.trim().replace(/\s+/g, ' ');
  if (!s) return '';
  return s[0].toUpperCase() + s.slice(1) + (/[.!?]$/.test(s) ? '' : '.');
}
// FR 7.4: during dictation everything is note text, except "end note".
export function readDictation(heard) {
  const text = normalise(heard);
  if (similarity(text.replace(WAKE, ''), 'end note') >= MIN_SIMILARITY) return { text: '', end: true };
  const tail = /^(.*\S)[\s,.]+end note[.!]?$/i.exec(heard.trim());         // said without a pause after the last sentence
  return tail ? { text: sentence(tail[1].replace(/[\s,.]+$/, '')), end: true } : { text: sentence(heard), end: false };
}

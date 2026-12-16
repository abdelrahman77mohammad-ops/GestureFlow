# Architecture

The code follows the project diagrams: the ten services keep their names and IDs, and the main classes keep the names of the class diagrams where they exist in the code.

## Services and where they are

| ID | Service | Runs in | Code |
|---|---|---|---|
| SS1 | Gesture Recognition | browser | `public/js/gesture` |
| SS2 | Speech Recognition | browser | `public/js/speech` |
| SS3 | Image Viewer | browser | `public/js/viewer` |
| SS4 | Dashboard Interface | browser | `public/js/pages` |
| SS5 | Authentication Service | server | `server/services/auth.js` |
| SS6 | Patient Records | server | `server/services/patients.js` |
| SS7 | Audit Reporting | server | `server/services/audit.js` |
| SS8 | Safety Gate | browser, with the note and role checks repeated on the server | `public/js/gate` |
| SS9 | Evaluation Service | scoring in the browser, storage on the server | `public/js/evaluation`, `server/services/evaluation.js` |
| SS10 | System Support | server | `server/services/support.js` |

`public/js/engine.js` joins the inputs to the gate, and the gate to the viewer, the notes and the audit trail.

## Data flow of one gesture

1. `TrackingManager` reads a webcam frame and finds 21 points on each hand. The picture stays on the computer.
2. `FilterManager` drops uncertain hands and accepts a pose only after 3 frames.
3. `GestureManager` asks every `GestureDetector` for events.
4. The event becomes a command: name, source, value.
5. `SafetyGate` checks arming, an open question, and the patient rules.
6. The viewer changes, and the command is stored in the audit trail with its result and reason.

Voice enters at step 4 through `CommandManager`, and the mouse enters there too, so all inputs pass the same checks. Zoom and pan repeat steps 1 to 6 many times a second, so the audit trail gets one entry when the movement ends.

## SOLID in the code

| Principle | Example |
|---|---|
| Single responsibility | `FilterManager` only filters, `ArmingManager` only arms |
| Open/closed | a new gesture is a new `GestureDetector`, a new note rule is a new `NoteRule` |
| Liskov substitution | every detector, matcher, rule and sensitive action can replace its parent |
| Interface segregation | the gate receives only the functions it uses, not the whole page |
| Dependency inversion | the gate, the recogniser and the services receive what they need from outside, so the tests can replace it |

## Database

SQLite, one file. Tables: `users`, `sessions`, `patients`, `lab_results`, `image_series`, `notes`, `drafts`, `audit`, `settings`, `voice_commands`, `trials`, `study`, `room_state`. Triggers in the database refuse every change to `notes` and `audit`.

## Security

- Passwords are stored with scrypt and a separate salt. Session tokens are stored as hashes.
- The role is checked on the server for every address.
- The page may connect only to its own server, so the hand-tracking library cannot send anything out.
- Voice is different: the browser sends the sound to its own speech service (Microsoft for Edge, Google for Chrome). This is the external Speech Recognition Service of the context diagram.

## Known limits

- Tracking confidence is the handedness score of the hand model, because the model gives no other score per hand.
- Some browsers report no speech confidence. In that case only exact phrases are accepted.
- "Today's patients" is a fixed demonstration list.

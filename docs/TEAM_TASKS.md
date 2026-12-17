# Team tasks

Each member makes one improvement in their own service, on their own branch, from their own GitHub account.

| Member | Branch | File to edit | Task |
|---|---|---|---|
| Abdulrahman Mohammad | `abdulrahman-mohammad` | this file | Plan the tasks and review the branches |
| Youssef Gamal | `youssef-gamal` | `server/seed.js` | [More ways to say a voice command](#youssef-gamal-speech-recognition) |
| Esraa Gamal | `esraa-gamal` | `public/js/pages/login.js` | [Show password on the login page](#esraa-gamal-dashboard-interface) |
| Youssef Elserafy | `youssef-elserafy` | `tests/api.test.js` | [Test what each role may not do](#youssef-elserafy-authentication-and-patient-records) |
| Nouran Reda | `nouran-reda` | `tests/gate.test.js` | [Test that discarding a note asks first](#nouran-reda-safety-gate) |
| Abdelrahman Bassem | `abdelrahman-bassem` | `docs/USER_GUIDE.md` | [More answers in the user guide](#abdelrahman-bassem-system-support) |

## Steps for everyone

1. Accept the [invitation](https://github.com/abdelrahman77mohammad-ops/GestureFlow/invitations) with your own account.
2. Open the repository. Press the button **main** above the files, type your branch name from the table, and choose **Create branch**.
3. Stay on your branch. Open your file and press the pencil (**Edit this file**).
4. Read the part of the code around your change first, then do your task below.
5. Press **Commit changes**. Write in your own words what you changed. Commit to your own branch, not to `main`.
6. Tell Abdulrahman that you finished. The tests are run on your branch before anything is merged.

To try your change on a computer: choose your branch, press **Code**, **Download ZIP**, then run `npm install`, `npm test` and `npm start`.

## Youssef Gamal: Speech Recognition

**The problem:** "Flow, next" works, but "Flow, previous" is not understood. "Make it bigger" and "make it smaller" are not understood either.

1. Open `server/seed.js` and find `VOICE_COMMANDS`. Every entry has four parts: the phrase, the command it runs, its description, and whether it is shown on the help card.
2. Look at `['go back', 'previousImage', '', false]`. It is a second way to say "previous image".
3. Add three entries of the same shape: one for "previous", one for "make it bigger" and one for "make it smaller". The zoom commands are `zoomIn` and `zoomOut`.
4. Every entry ends with a comma.

**Finished when:** typing "Flow, previous" in the command box shows the previous image. Use a new `data` folder, because the phrases are stored when the database is created.

**Be ready to explain:** how spoken text becomes a command (`public/js/speech/grammar.js`).

## Esraa Gamal: Dashboard Interface

**The problem:** the user cannot check a password before pressing Log in, and the account is locked after 5 mistakes.

1. Open `public/js/pages/login.js`. `h('input', {...})` creates a field, and `pass` is the password field.
2. Beside `pass`, create a checkbox: an `input` whose `type` is `'checkbox'`.
3. Give it an `onchange` function. When the box is checked, set `pass.type` to `'text'`. Otherwise set it to `'password'`.
4. Show it under the password field, after `field('Password', pass)`, inside a `label` with the words "Show password".
5. In `public/css/app.css` the rule for `input` makes every field wide. Add a small rule so that the checkbox is about 20 px wide and the label is 44 px high.

**Finished when:** checking the box shows the password, and clearing it hides the password again.

**Be ready to explain:** how the page is built with `h()` (`public/js/ui.js`).

## Youssef Elserafy: Authentication and Patient Records

**The problem:** only a surgeon may write a draft note or control the room screen. The server already refuses the other roles, but no test proves it for these two addresses.

1. Open `tests/api.test.js`. `surgeon`, `staff` and `admin` are three logged-in users, and `call(user, method, path, body)` sends a request.
2. Look at the test "FR 13.4, 13.5 accounts and roles". It expects status 403, which means "not allowed".
3. At the end of the file add a new `test(...)`. For `staff` and for `admin`, send `PUT` to `/draft` and `PUT` to `/room`, and expect 403 each time.

**Finished when:** `npm test` shows one more test, and all tests pass.

**Be ready to explain:** how `need('notes.write')` in `server/app.js` checks the role.

## Nouran Reda: Safety Gate

**The problem:** discarding a note is a sensitive action, so it must ask first. There are tests for switching a patient and saving a note, but none for discarding.

1. Open `tests/gate.test.js`. `setup()` creates a safety gate. `V` is a voice command and `G` is a gesture.
2. Look at the test "FR 17.1, 17.2, 17.5 switching asks first". Yours has the same shape.
3. At the end of the file add a new `test(...)`. Put a draft in `x.s.draft`, as the test "FR 15.6" does.
4. Submit `V('discardNote')` and expect the status `waiting`. Submit `G('cancel')` and expect that the draft is still there.
5. Submit `V('discardNote')` again, then `G('confirm')`, and expect that the draft is `null`.

**Finished when:** `npm test` shows one more test, and all tests pass.

**Be ready to explain:** why a sensitive action waits 8 seconds for an answer (`public/js/gate/safetyGate.js`).

## Abdelrahman Bassem: System Support

**The problem:** the table "When something does not work" in the user guide does not cover some common situations.

1. Open `docs/USER_GUIDE.md` and go to the last table.
2. Use the system and write what to do, in your own words, in each of these situations:
   - Swiping to the right shows the previous image. (Look at **Switch direction** in Camera check.)
   - The account is locked after 5 wrong passwords.
   - The system asks you to log in again after a long time without use.
   - The app says a name could be two patients.
3. Each row has the form `| You see | Do this |`.

**Finished when:** the table has four more rows, and **Preview** shows them correctly.

**Be ready to explain:** where the app shows this guide (the page **Guides**).

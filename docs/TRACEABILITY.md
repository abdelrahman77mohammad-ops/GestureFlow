# Requirements and tests

Each of the 128 low-level requirements is linked to at least one check.

- **Automatic**: a named test in the `tests` folder. Run all of them with `npm test`.
- **Browser run**: checked in the running app on 16 December 2026, with a simulated camera that showed photos of real hands (open palm, thumbs-up, thumbs-down) and with simulated speech.
- **By hand**: the team must check it on a real computer.

The zoom and pan gestures (FR 3.2, 3.3) have been tested only with calculated hand points. Test them with real hands before the demo.

| Requirement | Text | Check |
|---|---|---|
| FR 1.1 | The system shall read video from the webcam and detect up to two hands in each frame. | Browser run |
| FR 1.2 | The system shall locate 21 landmark points on each detected hand. | Browser run |
| FR 1.3 | The system shall give each detection a tracking confidence from 0 to 100%. | Browser run |
| FR 1.4 | The system shall show a mirrored camera preview with the tracked hand skeleton. | Browser run |
| FR 1.5 | The system shall show the detected pose (open palm, fist, pinch, thumbs-up or thumbs-down) next to the preview. | Automatic: `gesture.test.js` |
| FR 1.6 | The system shall run hand tracking on the user's own computer and shall not send video anywhere. | By hand: Check the network list in the browser while the camera is on |
| FR 2.1 | The system shall ignore all hand gestures until the surgeon holds an open palm, fingers up, still in front of the camera for 1 second. | Automatic: `gesture.test.js` |
| FR 2.2 | The system shall show the progress of the arming hold on screen as a ring that fills in 1 second. | Browser run |
| FR 2.3 | The system shall restart the arming hold if the palm moves more than 0.35 of the hand's size or tilts more than 35° from upright. | Automatic: `gesture.test.js` |
| FR 2.4 | The system shall disarm gesture control automatically after 10 seconds without a command. | Automatic: `gesture.test.js` |
| FR 2.5 | The system shall require the palm to be lowered before gesture control can be armed again. | Automatic: `gesture.test.js` |
| FR 3.1 | The system shall allow surgeons to move to the next or previous image by swiping an open hand left or right. | Automatic: `gesture.test.js` |
| FR 3.2 | The system shall allow surgeons to zoom the image by pinching with both hands and moving the hands apart or together. | Automatic: `gesture.test.js` |
| FR 3.3 | The system shall allow surgeons to pan a zoomed image by pinching with one hand and dragging. | Automatic: `gesture.test.js` |
| FR 3.4 | The system shall allow surgeons to confirm with a thumbs-up and to cancel with a thumbs-down, each held for 0.4 seconds. | Automatic: `gesture.test.js` |
| FR 3.5 | The system shall recognise the same gestures at distances from 40 cm to 100 cm from the camera. | Automatic: `gesture.test.js` |
| FR 4.1 | The system shall accept a movement as a swipe only if it is faster than 6 hand-sizes per second, longer than 1.5 hand-sizes, and mostly straight and horizontal. | Automatic: `gesture.test.js` |
| FR 4.2 | The system shall wait at least 600 ms between two swipes. | Automatic: `gesture.test.js` |
| FR 4.3 | The system shall accept a pose only after it has been seen in 3 frames in a row. | Automatic: `gesture.test.js` |
| FR 4.4 | The system shall smooth the hand position used for panning so that small tracker jitter does not move the image. | Automatic: `gesture.test.js` |
| FR 4.5 | The system shall ignore any gesture when the hand-tracking confidence is below 60%. | Automatic: `gesture.test.js` |
| FR 4.6 | The system shall cancel an arming hold when the hand leaves the camera view. | Automatic: `gesture.test.js` |
| FR 5.1 | The system shall listen to the microphone while voice control is switched on. | Browser run |
| FR 5.2 | The system shall convert speech to English text. | By hand: Needs a real microphone |
| FR 5.3 | The system shall give each recognised phrase a speech confidence from 0 to 100%. | Browser run |
| FR 5.4 | The system shall show the microphone state (off or listening) on screen. | Browser run |
| FR 5.5 | The system shall allow users to switch voice control on and off. | Browser run |
| FR 6.1 | The system shall accept spoken commands from a fixed list (for example: next image, zoom in, open lab results, undo). | Automatic: `gate.test.js` |
| FR 6.2 | The system shall accept a command that starts with the wake word “Flow” even when gesture control is not armed. | Automatic: `gate.test.js` |
| FR 6.3 | The system shall accept a command that differs slightly from the listed phrase, if it is at least 78% similar. | Automatic: `gate.test.js` |
| FR 6.4 | The system shall allow surgeons to select a patient by saying “switch to” followed by the patient's name. | Automatic: `gate.test.js` |
| FR 6.5 | The system shall allow surgeons to disarm gesture control by saying “standby”. | Automatic: `gate.test.js` |
| FR 7.1 | The system shall start dictation when the surgeon says “start note” and stop when they say “end note”. | Automatic: `gate.test.js` |
| FR 7.2 | The system shall add each spoken sentence to a draft note, with a capital letter and a full stop. | Automatic: `gate.test.js` |
| FR 7.3 | The system shall show the draft on screen marked “Draft, not saved”. | Browser run |
| FR 7.4 | The system shall treat everything said during dictation as note text, except “end note”. | Automatic: `gate.test.js` |
| FR 7.5 | The system shall allow surgeons to discard the draft by saying “discard note”. | Browser run |
| FR 8.1 | The system shall ignore speech recognised with a confidence below 60%. | Browser run |
| FR 8.2 | The system shall ignore speech that matches no command, and say that nothing happened. | Browser run |
| FR 8.3 | The system shall show the text it heard, and the command it matched, after each utterance. | Browser run |
| FR 8.4 | The system shall refuse to choose a patient by voice when two names are almost equally similar to what was said. | Automatic: `gate.test.js` |
| FR 8.5 | The system shall allow users to type a command instead when the microphone is not available. | Browser run |
| FR 9.1 | The system shall display the patient's images one at a time with the image title and position (for example, “Image 2 of 3”). | Browser run |
| FR 9.2 | The system shall allow zoom levels from 100% to 800%. | Browser run |
| FR 9.3 | The system shall keep a zoomed image inside the viewer when panning. | By hand: Zoom in and drag to every edge |
| FR 9.4 | The system shall reset zoom and position when the image changes. | Browser run |
| FR 9.5 | The system shall allow surgeons to undo the last view change by voice. | Browser run |
| FR 9.6 | The system shall allow surgeons to reset the view by saying “reset view”. | Browser run |
| FR 10.1 | The system shall display the patient's name, MRN, age, sex and allergy alert in a banner at all times. | Browser run |
| FR 10.2 | The system shall display the patient's name and MRN on the image viewer. | Browser run |
| FR 10.3 | The system shall display a list of today's patients with name, MRN, age and sex. | Browser run |
| FR 10.4 | The system shall highlight the open patient in the list. | Browser run |
| FR 10.5 | The system shall flash the banner when the patient changes. | Browser run |
| FR 11.1 | The system shall display the current state (Standby, Arming, Armed or Confirm?) at all times. | Browser run |
| FR 11.2 | The system shall show a confirmation panel with a countdown whenever a sensitive action is waiting. | Browser run |
| FR 11.3 | The system shall show the reason on screen when a command is blocked. | Browser run |
| FR 11.4 | The system shall show states with text and shape as well as colour, so they are clear to colour-blind users. | Browser run |
| FR 11.5 | The system shall use buttons at least 44 px high and text that can be read from 2 metres away. | Browser run |
| FR 11.6 | The system shall display the most recent audit entries on screen. | Browser run |
| FR 12.1 | The system shall allow surgeons to open the current patient's lab results by saying “open lab results”. | Browser run |
| FR 12.2 | The system shall display each result with its test name, value, unit and reference range. | Browser run |
| FR 12.3 | The system shall mark results above the reference range “High” and below it “Low”, using text as well as colour. | Browser run |
| FR 12.4 | The system shall allow surgeons to open the patient's saved notes by saying “open notes”. | Browser run |
| FR 12.5 | The system shall display saved notes with their time and author, newest first. | Browser run |
| FR 13.1 | The system shall allow users to log in with a username and password. | Automatic: `api.test.js` |
| FR 13.2 | The system shall lock an account for 15 minutes after 5 failed login attempts. | Automatic: `api.test.js` |
| FR 13.3 | The system shall log users out after 60 minutes without activity. | Automatic: `api.test.js` |
| FR 13.4 | The system shall allow administrators to create, edit and deactivate user accounts. | Automatic: `api.test.js` |
| FR 13.5 | The system shall give each role (surgeon, OR staff, administrator) only the actions it needs. | Automatic: `api.test.js` |
| FR 13.6 | The system shall store passwords hashed. | Automatic: `api.test.js` |
| FR 14.1 | The system shall store patients, lab results and image-series descriptions in a database. | Automatic: `api.test.js` |
| FR 14.2 | The system shall provide an API that returns the list of patients and the full record of one patient. | Automatic: `api.test.js` |
| FR 14.3 | The system shall allow only authorised roles to open patient records. | Automatic: `api.test.js` |
| FR 14.4 | The system shall answer a patient request within 500 ms for 95% of requests. | Automatic: `api.test.js` |
| FR 14.5 | The system shall reject a request for a patient that does not exist. | Automatic: `api.test.js` |
| FR 15.1 | The system shall save a note only for the patient and MRN it was started for. | Automatic: `api.test.js` |
| FR 15.2 | The system shall refuse to save a note when its MRN does not match the patient record, and keep the draft. | Automatic: `api.test.js` |
| FR 15.3 | The system shall store each saved note with its time, author and source (voice, gesture or mouse). | Automatic: `api.test.js` |
| FR 15.4 | The system shall not allow a saved note to be edited or deleted. | Automatic: `api.test.js` |
| FR 15.5 | The system shall refuse notes that are empty or longer than 2000 characters. | Automatic: `api.test.js` |
| FR 15.6 | The system shall keep the draft and tell the surgeon when saving fails. | Automatic: `gate.test.js` |
| FR 16.1 | The system shall record every command with its time, source (gesture, voice or mouse), name and result (accepted, blocked or waiting). | Automatic: `api.test.js` |
| FR 16.2 | The system shall record the reason when a command is blocked. | Automatic: `api.test.js` |
| FR 16.3 | The system shall store audit entries in the database. | Automatic: `api.test.js` |
| FR 16.4 | The system shall allow administrators to filter the audit trail by date, patient and source. | Automatic: `api.test.js` |
| FR 16.5 | The system shall not allow audit entries to be edited or deleted. | Automatic: `api.test.js` |
| FR 17.1 | The system shall ask for confirmation before saving a note, discarding a note or switching patient. | Automatic: `gate.test.js` |
| FR 17.2 | The system shall allow surgeons to confirm with a thumbs-up or by saying “confirm”, and to cancel with a thumbs-down or by saying “cancel”. | Automatic: `gate.test.js` |
| FR 17.3 | The system shall cancel a pending confirmation after 8 seconds and leave all data unchanged. | Automatic: `gate.test.js` |
| FR 17.4 | The system shall reject every other command while a confirmation is pending. | Automatic: `gate.test.js` |
| FR 17.5 | The system shall show the patient's name and MRN in the confirmation message when the action is a patient switch. | Automatic: `gate.test.js` |
| FR 18.1 | The system shall refuse to switch patient while a note is being dictated or has not been saved. | Automatic: `gate.test.js` |
| FR 18.2 | The system shall bind each draft note to the patient and MRN it was started for. | Automatic: `gate.test.js` |
| FR 18.3 | The system shall refuse to switch to the patient that is already open. | Automatic: `gate.test.js` |
| FR 18.4 | The system shall keep the draft note unchanged when a switch is refused. | Automatic: `gate.test.js` |
| FR 18.5 | The system shall apply the same wrong-patient checks to gesture, voice and mouse commands. | Automatic: `gate.test.js` |
| FR 19.1 | The system shall turn every gesture and every voice command into the same kind of command before it is checked and carried out. | Automatic: `gate.test.js` |
| FR 19.2 | The system shall pass every command through one safety check before it changes anything. | Automatic: `gate.test.js` |
| FR 19.3 | The system shall keep working by voice when the camera is not available. | Browser run |
| FR 19.4 | The system shall keep working by gesture when the microphone is not available. | Browser run |
| FR 19.5 | The system shall show which inputs (camera and microphone) are available at all times. | Browser run |
| FR 20.1 | The system shall allow administrators to run a guided trial that asks the participant to perform each gesture 4 times and to rest between them. | Browser run |
| FR 20.2 | The system shall calculate recall per gesture, false positives per hour and a confusion matrix from the trial, and show the report on screen. | Automatic: `gesture.test.js` |
| FR 20.3 | The system shall display the median and 95th-percentile processing time and gesture-to-command time. | Automatic: `gesture.test.js` |
| FR 20.4 | The system shall allow administrators to download a trial recording that contains hand landmarks only, never video. | Automatic: `api.test.js` |
| FR 20.5 | The system shall replay a saved recording with different thresholds and report the effect on accuracy. | Automatic: `gesture.test.js` |
| FR 20.6 | The system shall calculate the System Usability Scale score and compare task times for gestures and mouse in the usability study. | Automatic: `gesture.test.js` |
| FR 21.1 | The system shall allow administrators to change the arming hold time, the auto-disarm time and the confirmation time. | Automatic: `gesture.test.js` |
| FR 21.2 | The system shall allow administrators to change the minimum tracking confidence and the minimum speech confidence. | Automatic: `api.test.js` |
| FR 21.3 | The system shall allow administrators to change the swipe speed and swipe distance thresholds. | Automatic: `api.test.js` |
| FR 21.4 | The system shall check that each setting is inside a safe range before saving it. | Automatic: `api.test.js` |
| FR 21.5 | The system shall record every settings change in the audit trail. | Automatic: `api.test.js` |
| FR 21.6 | The system shall allow administrators to restore the default settings. | Automatic: `api.test.js` |
| FR 22.1 | The system shall show a quick-reference card of all gestures and voice commands on one screen. | Browser run |
| FR 22.2 | The system shall offer a practice mode in which gestures and commands are recognised but change no data. | Automatic: `gate.test.js` |
| FR 22.3 | The system shall show a short tutorial the first time a user logs in. | Browser run |
| FR 22.4 | The system shall open the quick-reference card when the user says “help”. | Browser run |
| FR 22.5 | The system shall show example phrases next to the voice box. | Browser run |
| FR 23.1 | The system shall be delivered with an installation guide that a new IT staff member can follow to set it up in under 1 working day. | Read the document |
| FR 23.2 | The system shall be delivered with a user guide for surgeons and OR staff. | Read the document |
| FR 23.3 | The system shall provide API documentation that lists every endpoint with its inputs and outputs. | Read the document |
| FR 23.4 | The system shall be delivered with an architecture description (subsystems, data flow and interfaces). | Read the document |
| FR 23.5 | The system shall be delivered with a table that links every requirement to at least one test. | Read the document |
| FR 24.1 | The system shall allow administrators to export the audit trail as a CSV file. | Automatic: `api.test.js` |
| FR 24.2 | The system shall allow administrators to export a trial report as a PDF or CSV file. | Automatic: `api.test.js` |
| FR 24.3 | The system shall allow administrators to export a patient's saved notes as a PDF file. | Automatic: `api.test.js` |
| FR 24.4 | The system shall add the date, the time and the name of the person to every export. | Automatic: `api.test.js` |
| FR 24.5 | The system shall record every export in the audit trail. | Automatic: `api.test.js` |

## Non-functional requirements

| ID | Check |
|---|---|
| NFR 1 | Evaluation page: "Gesture to command, 95th percentile" must be 150 ms or less on the demo laptop |
| NFR 2 | Evaluation page: trial with 10 minutes of idle time. Recall 90% or more, 1 false positive per hour or fewer |
| NFR 3 | Automatic: passwords are hashed and recordings hold no picture. HTTPS is forced on the hosting service |
| NFR 4 | Evaluation page: study sheets of at least 3 participants. Mean SUS 68 or more |

# Database integration

GestureFlow stores its data in a SQLite database, in the file `data/gestureflow.db`. The pages below show one action in the app and the same data in the database, before and after it.

The pictures were made on 16 December 2026 with a new database and simulated speech. The dark pictures show the real output of `npm run db`. Times in the database are in UTC, two hours behind the times on the screen.

## 1. A note saved by voice

The surgeon said "Flow, start note", dictated one sentence, and then said "end note", "save note" and "confirm".

| Before | After |
|---|---|
| ![The notes tab before](database/1a-app-before.png) | ![The notes tab after, with the new note](database/1b-app-after.png) |

The `notes` table went from 4 rows to 5. The new row holds the MRN, the author, the source and the time.

![The notes table before and after](database/1c-database.png)

## 2. Every command in the audit trail

![The audit log on the surgeon's screen](database/2a-app-audit.png)

Accepted, waiting and blocked commands are all stored, with the reason.

![The audit table](database/2b-database.png)

## 3. A new account

The administrator created the account `dr.salma`.

![The user accounts page](database/3a-app-account.png)

The password is stored only as a salted hash.

![The users table before and after](database/3b-database.png)

## 4. A changed setting

The administrator changed the arming hold time from 1 to 1.5 seconds. An unsafe value of 0 was refused first, and that is in the audit trail too.

![The settings page](database/4a-app-setting.png)

![The settings table before and after, and the audit table](database/4b-database.png)

## 5. Saved notes and audit entries cannot be changed

Even with direct access to the database, these commands are refused by triggers.

![Four refused commands](database/5-database-refuses-changes.png)

## See it live

Open two windows side by side: the app, and a terminal in the project folder.

```
npm run db notes -- --watch
```

Save a note in the app. The new row appears in the terminal within a second. Other tables: `audit`, `users`, `settings`, `drafts`, `patients`, `lab_results`, `trials`. Add `--app` to read the database of the Windows app:

```
npm run db notes -- --watch --app
```

# API documentation

All addresses start with `/api`. Bodies and answers are JSON unless a file is named. The session is a cookie that login sets. Every request that changes something needs the header `X-GestureFlow: 1`. The header `X-Background: 1` marks an automatic refresh, which does not count as user activity.

An error is `{ "error": "text" }`: 400 wrong input, 401 not logged in, 403 role not allowed, 404 not found, 409 conflict, 423 account locked.

## SS5 Authentication Service

| Method and address | Who | Input | Output |
|---|---|---|---|
| `POST /login` | everyone | `username`, `password` | the user, and the session cookie |
| `POST /logout` | logged in | none | `ok` |
| `GET /me` | logged in | none | the user and their permissions |
| `POST /activity` | logged in | none | `ok`, restarts the 60-minute timer |
| `POST /tutorial-done` | logged in | none | `ok` |
| `GET /users` | administrator | none | all accounts, without passwords |
| `POST /users` | administrator | `username`, `fullName`, `role`, `password` | the new account |
| `PUT /users/:id` | administrator | any of `fullName`, `role`, `password`, `active`, `unlock` | the changed account |

## SS6 Patient Records

| Method and address | Who | Input | Output |
|---|---|---|---|
| `GET /patients` | logged in | none | today's patients |
| `GET /patients/:mrn` | surgeon, OR staff | none | record with `labs`, `images`, `notes` |
| `GET /patients/:mrn/notes` | surgeon, OR staff | none | notes, newest first |
| `POST /patients/:mrn/notes` | surgeon | `mrn`, `text`, `source` | the saved note. 409 when the MRN does not match |
| `GET /draft` | surgeon | none | the user's draft, or `null` |
| `PUT /draft` | surgeon | `mrn`, `text` | the stored draft |
| `DELETE /draft` | surgeon | none | `ok` |

There is no address that edits or deletes a saved note.

## SS7 Audit Reporting

| Method and address | Who | Input | Output |
|---|---|---|---|
| `POST /audit` | surgeon | `source`, `command`, `result`, `reason`, `mrn` | the stored entry |
| `GET /audit/recent` | logged in | none | the 12 latest entries |
| `GET /audit` | administrator | query `from`, `to`, `mrn`, `source` | `total` and up to 500 `rows` |
| `GET /export/audit` | administrator | the same query | CSV file |
| `GET /export/notes/:mrn` | administrator | none | PDF file |
| `GET /export/trial/:id` | administrator | query `format=csv` for CSV | PDF or CSV file |

There is no address that edits or deletes an audit entry.

## SS8 Safety Gate

| Method and address | Who | Input | Output |
|---|---|---|---|
| `PUT /room` | surgeon | what the viewer shows now | `ok` |
| `GET /room` | OR staff | none | the surgeons who use the viewer now |

## SS9 Evaluation Service

| Method and address | Who | Input | Output |
|---|---|---|---|
| `GET /trials` | administrator | none | list of trials |
| `POST /trials` | administrator | `participant`, `complete`, `report`, `recording` | the stored trial |
| `GET /trials/:id` | administrator | none | trial with its report |
| `GET /trials/:id/recording` | administrator | none | hand landmarks, JSON file |
| `GET /study` | administrator | none | study sheets |
| `PUT /study` | administrator | `participant`, `gestureTimes` (5), `mouseTimes` (5), `sus` (10) | all study sheets |

## SS10 System Support

| Method and address | Who | Input | Output |
|---|---|---|---|
| `GET /settings` | logged in | none | settings with their safe ranges |
| `PUT /settings` | administrator | `key: number` pairs | all settings. 400 when a value is outside its range |
| `POST /settings/restore` | administrator | none | all settings |
| `GET /commands` | logged in | none | voice commands |
| `GET /docs/:name` | logged in | `guide`, `install`, `api`, `architecture`, `traceability` | text of the guide |
| `GET /health` | everyone | none | `ok` |

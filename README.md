# GestureFlow

Touchless Medical Interface System. A surgeon controls medical images, lab results and notes with hand gestures and voice, using an ordinary webcam and microphone.

CSE251 Software Engineering, Alamein International University.

> Demonstration system with simulated patients and computer-drawn sample images. It is not a clinical tool.

## Website

**[gestureflow-production.up.railway.app](https://gestureflow-production.up.railway.app)**

Log in with one of the [demo accounts](#demo-accounts). Use Google Chrome or Microsoft Edge and allow the camera and the microphone.

## Demo

[![The surgeon's screen](docs/screenshots/viewer.png)](https://abdelrahman77mohammad-ops.github.io/GestureFlow/docs/demo/gestureflow-demo.mp4)

[Watch the demo video](https://abdelrahman77mohammad-ops.github.io/GestureFlow/docs/demo/gestureflow-demo.mp4) (7 minutes, Arabic narration): every page with the three user types, the real hand gestures, the database changing live, and the backend code.

## What is in this repository

| Part | Where |
|---|---|
| Frontend | [`public`](public) |
| Backend | [`server`](server), with the [API documentation](docs/API.md) |
| Database integration | [Screenshots of the app and the database, before and after](docs/DATABASE.md) |
| Demo video | [Watch it online](https://abdelrahman77mohammad-ops.github.io/GestureFlow/docs/demo/gestureflow-demo.mp4), file: [`docs/demo/gestureflow-demo.mp4`](docs/demo/gestureflow-demo.mp4) |
| Clickable UI prototype | [Open the prototype](https://abdelrahman77mohammad-ops.github.io/GestureFlow/prototype/): 46 linked screens. The files are in [`prototype`](prototype) |
| Deployment | [Open the website](https://gestureflow-production.up.railway.app), hosted on Railway. [Deployment steps](docs/INSTALL.md#on-a-free-hosting-service-railway) |
| Tests | [`tests`](tests), with the [requirements table](docs/TRACEABILITY.md) |

## Team

| Name | Service | Requirements | Main folders |
|---|---|---|---|
| Abdulrahman Mohammad | SS1 Gesture Recognition | FR 1 to 4 | `public/js/gesture` |
| Youssef Gamal | SS2 Speech Recognition | FR 5 to 8 | `public/js/speech` |
| Esraa Gamal | SS3 Image Viewer, SS4 Dashboard Interface | FR 9 to 12 | `public/js/viewer`, `public/js/pages`, `public/css` |
| Youssef Elserafy | SS5 Authentication, SS6 Patient Records, SS7 Audit | FR 13 to 16 | `server` |
| Nouran Reda | SS8 Safety Gate, SS9 Evaluation | FR 17 to 20 | `public/js/gate`, `public/js/evaluation`, `tests` |
| Abdelrahman Bassem | SS10 System Support | FR 21 to 24 | `server/services/support.js`, `docs`, `desktop` |

## How to run

**As a computer app (Windows 10 or 11):** open `dist/GestureFlow/GestureFlow.exe`. Nothing needs to be installed. The folder is created by `npm run desktop` and is not stored in Git.

**From the code:** install [Node.js](https://nodejs.org) 22.13 or newer, then:

```
npm install
npm start
```

Open http://localhost:5210 in Microsoft Edge or Google Chrome and allow the camera and the microphone.

Run the tests with `npm test`. See what is stored in the database with `npm run db`, or live with `npm run db notes -- --watch`.

## Demo accounts

| User type | Username | Password |
|---|---|---|
| Surgeon | `dr.mohamed` | `Surgeon@251` |
| OR staff | `nurse.mariam` | `Staff@251` |
| Administrator | `admin.omar` | `Admin@251` |

## Built with

- Frontend: HTML, CSS and JavaScript modules
- Backend: Node.js and Express
- Database: SQLite, in `data/gestureflow.db`
- Hand tracking: MediaPipe Hand Landmarker, on the user's own computer
- Speech: the speech service of the browser

## Guides

[User guide](docs/USER_GUIDE.md) · [Installation and deployment](docs/INSTALL.md) · [API](docs/API.md) · [Architecture](docs/ARCHITECTURE.md) · [Requirements and tests](docs/TRACEABILITY.md)

# Installation guide

## On one Windows computer

You need Windows 10 or 11, Microsoft Edge or Google Chrome, a webcam and a microphone.

1. Copy the whole `GestureFlow` folder to the computer. Keep the files inside it together.
2. Open `GestureFlow.exe`. Windows may show a blue warning because the file is not signed: choose "More info", then "Run anyway".
3. Log in as the administrator and change the demo passwords in User accounts.
4. Open Camera check and test the gestures in the light of the room.
5. If gestures are missed or happen by mistake, run a trial in Evaluation and tune the values in Settings.

All data is in the `data` folder beside the program. To make a backup, close the program and copy `data/gestureflow.db`.

## From the source code

1. Install Node.js 22.13 or newer.
2. Run `npm install`, then `npm start`.
3. Open http://localhost:5210.
4. To build the Windows app, run `npm run desktop`. The result is in `dist/GestureFlow`.

| Variable | Meaning | Default |
|---|---|---|
| `PORT` | Port of the server | 5210 |
| `DATA_DIR` | Folder of the database | `data` |
| `NODE_ENV` | `production` listens on the network and forces HTTPS | not set |

## On a free hosting service (Railway)

The website runs at https://gestureflow-production.up.railway.app

1. Push the code to a public GitHub repository.
2. On railway.com create an empty project, choose GitHub Repository, and paste the address of the repository.
3. In Variables set `NODE_ENV=production`, `NODE_VERSION=24` and `PORT=8080`, then choose Deploy.
4. In Settings, Networking, choose Generate Domain. The address uses HTTPS, which the camera and the microphone need.

The database returns to the demonstration data after every new deployment. To keep the data, add a volume and set `DATA_DIR` to its folder. A new commit is not deployed by itself when the repository was added by its address: deploy it again from Railway.

The file `render.yaml` holds the same settings for Render, which asks for a payment card.

Anyone who can read the repository can read the demo passwords. Never put real patient data in this system.

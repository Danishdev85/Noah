# Noah — Viva Guide

Team (equal members): Danish Shahzad, Ali Noor, Abdullah Shabir.
Supervisor: Sir Zeeshan Ali, University of Southern Punjab, Multan.
Live demo: https://noah-assistant-hub-2.web.app
Code: https://github.com/Danishdev85/Noah

## How to open the code in front of the examiners (no install needed)

1. Open https://github.com/Danishdev85/Noah in a browser.
2. Press the `.` (dot) key on the keyboard. The repo opens in VS Code Web
   (github.dev) with the full file tree, search, and code highlighting.
   Nothing is installed, nothing is downloaded.
3. Alternative: open https://vscode.dev/github/Danishdev85/Noah directly.
4. Alternative offline: the zip `Noah-project.zip` — unzip it, open the
   folder in VS Code on any PC. It contains the exact same code as GitHub.

## Where the frontend and backend are (both in this one repo)

```
Noah/
  client/                 Frontend — React + Vite
    src/App.jsx           Routing, auth, theme, navigation
    src/pages.jsx         Home, Chat, Voice, Memory, Reminders, Notes,
                          Daily Helper, Settings — all screens
    src/index.css         Theme (dark/light), colours, layout
    src/lib/              Firebase config, API client, helpers
  server/                 Backend — Node.js + Express
    app.js                All backend logic: token check, rate limit,
                          Gemini call, health endpoint
    index.js              Starts the server (Railway)
  firestore.rules         Database security rules (own data only)
  firebase.json           Hosting config
  README.md               Project overview, scope, fixes
  SETUP.md                How to run it yourself
  TEST-REPORT.md          Live test evidence
  VIVA-GUIDE.md           This file
```

## How it runs live (no VS Code needed at runtime)

- Frontend: built from `client/` and served by Firebase Hosting.
- Backend: `server/` runs on Railway, no card, free trial.
- Database: Cloud Firestore, project noah-assistant-hub-2.
- GitHub is storage and history only. It does not run the app.
- VS Code is only an editor. The live app runs without it.

## Demo order for the viva (5 minutes)

1. Open the live site, sign in, show the dashboard.
2. Chat: send "What can you help me with?" — real Gemini reply.
3. Chat: "remind me to call Ali tomorrow at 5pm" — reminder is created
   and appears in Reminders.
4. Notes: create a note, reload the page, it is still there (sync).
5. Voice: speak a question, hear the reply.
6. Daily Helper: prayer times for Multan, emergency numbers.
7. Settings: switch Dark / Light, show Sign out.
8. Offline: turn off Wi-Fi, type "show my notes" — rule-based answer,
   no AI, no model download.

## Questions the examiners usually ask

- "Where is the Gemini key?" — Only on the server, in Railway
  environment variables. Never in the frontend, never in GitHub.
  The frontend sends the message to the backend; the backend verifies
  the Firebase ID token, then calls Gemini.
- "Can one user see another user's data?" — No. Firestore rules allow
  a user only their own documents (`users/{their own id}/...`).
  Everything else is denied. The backend also verifies the token
  on every chat request.
- "What happens offline?" — FR-09: fixed rule-based commands only
  (notes, reminders, memory, emergencies, prayer times). Open-ended
  questions get a clear "full AI chat needs internet" message.
  Known deviation: Firestore offline persistence is not enabled,
  so after a full reload while offline, previously synced data is
  not available. Say this plainly if asked.
- "Why only one LLM?" — Scope decision, 9 requirements, 1 LLM
  (Gemini). No offline LLM, no training dataset.
- "Why was the first build deleted?" — Blank dashboard after
  sign-in (service worker cached the wrong file) and "Failed to
  fetch" in chat (backend was never hosted). This rebuild fixes
  both by design: no service worker, no Google Fonts import,
  no IndexedDB persistence, error boundary, auth timeout,
  no localhost fallback in production, backend hosted first.

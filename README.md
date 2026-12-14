# Noah — Natural Online Assistant Hub

Final-year project. Team (equal members): Danish Shahzad, Ali Noor, Abdullah Shabir.
Supervisor: Sir Zeeshan Ali, University of Southern Punjab, Multan.

Noah is a personal assistant hub: English AI chat (Gemini, online only), voice,
personal memory, reminders, notes, daily helper (prayer times + Pakistan
emergency numbers), cross-device sync, and rule-based offline mode.

## What this repo is — and what it is not

This is a **clean rebuild (December 2026)**. The first build was deleted after
two failures:

1. After sign-in the dashboard went blank. Root cause: the old service worker
   cached the app shell and served `index.html` in place of a JS file, poisoning
   the cache. Contributing causes: a Google Fonts `@import` that could stall
   first render, `enableIndexedDbPersistence()` hanging in some browsers, no
   error boundary, no auth timeout.
2. AI Chat showed "Failed to fetch". Root cause: the backend was never hosted
   and the live frontend defaulted to `http://localhost:4000`.

This rebuild fixes both, by design, not by patch:

- **No service worker at all.** No `sw.js` is shipped, nothing registers one.
  `main.jsx` still unregisters any stray worker left by the old build.
- **No Google Fonts `@import`.** System fonts only.
- **No `enableIndexedDbPersistence()`.** See TEST-REPORT.md for the FR-09
  deviation note and what replaces it.
- **ErrorBoundary + auth timeout (6s).** A render failure shows an error
  screen with Reload, never a blank page; auth never hangs on "Loading Noah…".
- **No localhost fallback in production.** If `VITE_API_URL` is not set in a
  production build, AI Chat honestly says "backend is not deployed yet"
  instead of fetching localhost and failing.
- **Backend first.** AI chat must not be called "working" until the backend is
  hosted and a real Gemini reply arrives on the live site after actually
  sending a message. See SETUP.md.

## Scope (final, 9 English-only functional requirements)

- FR-01 Cross-Device Synchronization — main feature, Cloud Firestore real-time.
- FR-02 AI Chat Assistant — English only, Gemini API, the only LLM. Frontend
  sends the message to the Express backend; backend verifies the Firebase ID
  token, adds relevant saved memory, calls Gemini with a server-side key.
- FR-03 Voice Interaction — English speech recognition + text-to-speech,
  masculine voice, pitch 0.85, rate 1.0, Speak/Stop, auto-speak setting.
- FR-04 Personal Memory — user-provided facts only, synced, edit/delete.
- FR-05 Reminders and Tasks — title + optional date/time, notifications where
  supported and permitted, chat answers about reminders come from saved records.
- FR-06 Notes Management — create/edit/delete/search, synced in real time.
- FR-07 Daily Helper — prayer times (free Aladhan API, method 1 Karachi,
  school 1 Hanafi) for a saved city; Pakistan emergency numbers
  15 Police, 1122 Rescue, 115 Edhi, 16 Fire, 130 Motorway.
- FR-08 User Account and Security — signup first, then sign-in, both tabs
  always shown. Firebase Auth; Firestore rules allow a user only their own
  records; backend verifies ID tokens.
- FR-09 Offline Mode — rule-based JavaScript only. No LLM, no model download.
  Fixed commands: show/add/search notes, show/add reminders, show memory,
  emergency numbers, prayer times, help. Unrecognised/open-ended requests
  get a clear "full AI chat needs internet" message.

Theme: dark navy `#050914` / `#0A1226`, electric blue `#38BDF8` to cyan
`#2DD4BF`, glassmorphism, system fonts, SVG icons only, no emojis in the UI.

## Stack

- Frontend: React 19 + Vite, Firebase Auth + Firestore, PWA manifest (no SW).
- Backend: Node.js + Express (`server/`, entry `index.js`, app in `app.js`).
  Also runs serverless on Vercel Hobby via `api/index.js` + `vercel.json`.
- Database: Cloud Firestore, rules in `firestore.rules`.
- Hosting: Firebase Hosting (`firebase.json`, public `client/dist`).
- Gemini model pinned: `gemini-2.5-flash` (see `server/.env.example`).

## Quick start

See `SETUP.md`. In short: create a NEW Firebase project (free tier, no card),
fill `client/.env`, deploy the backend first (Railway free trial, no card, or
Vercel Hobby), set `VITE_API_URL` to the deployed backend, build, deploy to
Firebase Hosting, then test by actually sending chat messages on the live site.

## Secrets

Never commit `.env`, service-account JSON, or API keys. The Gemini key lives
only in the backend host's variables and in `server/.env` locally, gitignored.
The frontend never sees the Gemini key.

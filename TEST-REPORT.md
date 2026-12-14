# Noah rebuild — test report (2026-12-15, local tests only)

**Status: code built and locally tested. NOT live yet, NOT fully tested on the
live site.** Live testing needs a new Firebase project + a hosted backend,
both of which need a browser (see SETUP.md steps 1, 3, 6). Do not claim the
live site works until those live tests pass.

## What changed vs the deleted first build

| Old bug | Fix in this rebuild |
|---|---|
| Service worker cached app shell, served index.html as JS, cache poisoned, blank after sign-in | **No service worker at all.** No `sw.js` shipped, nothing registers one. `main.jsx` unregisters any stray worker left by the old build. |
| Google Fonts `@import` could stall first render | Removed. System fonts only. Verified: 0 `fonts.googleapis` references in built CSS. |
| `enableIndexedDbPersistence()` hung in some browsers | Not used. See FR-09 deviation below. |
| No error boundary, render failure = blank page | `ErrorBoundary` in `main.jsx` + window error/unhandledrejection handlers + try/catch around `createRoot().render()`. |
| Auth could hang on "Loading Noah…" forever | `onAuthStateChanged` timeout: auth screen after 6s. Verified in headless test below. |
| Live frontend defaulted to `http://localhost:4000`, AI chat "Failed to fetch" | Production build has **no localhost fallback**. `API_URL` is empty unless `VITE_API_URL` is set; `sendChatMessage()` then throws a clear "backend is not deployed yet" error. Client fetch also has a 60s timeout with a clear timeout message. |
| Backend had no serverless option | `server/app.js` exports the Express app; `server/index.js` is the long-running entry; `api/index.js` + `vercel.json` run the same app on Vercel Hobby. |

## Local tests run 2026-12-15

1. **Client build:** `cd client && npm install && npm run build` — PASS.
   Output: `dist/assets/index-DrgNWZhL.js` 850 KB, CSS 11.5 KB. Chunk-size
   warning only (Firebase + React in one chunk); harmless for this project.
2. **Headless mount, no Firebase config:** served `dist/`, Puppeteer.
   App mounts and shows the "Noah needs setup" screen, no page errors,
   no blank. Correct: it must not pretend sync works without config.
3. **Headless mount, dummy Firebase config:** built with placeholder
   (invalid) Firebase values. After ~9s the signup-first auth screen renders
   (hero, "Create your account", both tabs), 5 interactive elements, no page
   errors. This is the auth-timeout path that used to hang/blank.
4. **Backend health:** `cd server && npm install && PORT=4001 node index.js`
   - `GET /api/health` → `{"status":"ok","service":"noah-backend",
     "authReady":true,"geminiConfigured":false,"model":"gemini-2.5-flash"}` — PASS
   - `POST /api/chat` without token → **401** — PASS (FR-08)
   - Unknown route → **404** — PASS
   - `geminiConfigured:false` is honest: no key was set in this test.
5. **Offline parser (FR-09):** 12/12 commands correct in Node:
   show notes, search notes, add note, show reminders, add reminder,
   show memory, emergency numbers, prayer times, help, open-ended question
   → "Full AI chat needs internet", empty input, find note. Memory relevance
   filter: relevant memory sent, irrelevant memory not sent.
6. **Secret scan:** no `AIza` key, no Gemini key, no password in the repo
   (`.env.example` files contain placeholders only). `grep` clean.
7. **Forbidden-term scan:** no Google Fonts import, no `enableIndexedDbPersistence`,
   no `sw.js`, no service-worker registration (only the unregister code in
   `main.jsx`), no emojis in `client/src`.

## Known deviation from the SRS (FR-09)

The SRS (section 5.9) says "Firestore offline persistence shall keep the
last synchronized data available on the device". This build does **not**
enable Firestore persistence, because that call hung first renders in some
browsers in the first build. Instead: Firestore's in-memory cache + the
offline rule parser + localStorage prayer cache cover the acceptance tests
(offline create note/reminder, view saved data while the app is open,
queue-and-sync on reconnect via the SDK). After a full reload while offline,
previously synced data is not available — that is the honest limit of this
choice, and it should be stated in the viva if asked. If the team wants
persistence back, re-enable it only behind a guarded, timed attempt and
re-test on Danish's phone.

## NOT yet tested (needs browser + new accounts)

- New Firebase project creation, Auth, Firestore rules deploy, Hosting deploy.
- Backend hosting (Railway or Vercel) with a real Gemini key + service account.
- Live AI chat: actually sending "introduce yourself", "hello", a real
  question on the live site and receiving a real Gemini reply.
- Two-device sync, voice on a real device, prayer fetch, notifications,
  offline commands + sync on the live site, second-account isolation.
- None of the above can be proven from this VM (its proxy blocks Firebase
  Auth), and none of it is claimed here.

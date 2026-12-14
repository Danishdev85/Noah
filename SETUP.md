# Noah — setup, step by step

Do the steps in order. Do **not** skip step 3: AI chat cannot work until the
backend is hosted. Do not tell anyone the site works until step 6 passes.

## 1. New Firebase project (free tier, no card)

The old project `noah-assistant-hub` was deleted on 2026-12-15. Do not restore
it unless Danish says so. Create a new one:

1. Go to Firebase Console, signed in as danishshahzad907@gmail.com.
2. Add project, name it `Noah` (note the new project ID — it will be different).
3. Enable **Authentication > Sign-in method > Email/Password**.
4. Create **Firestore Database**, production mode, location `asia-south1`.
5. Register a Web app, copy the web config.
6. Deploy the rules in `firestore.rules` (they allow a user only their own
   `users/{uid}/**` records).

## 2. Frontend config

```bash
cd client
cp .env.example .env
# Fill VITE_FIREBASE_* from step 1. Leave VITE_API_URL empty for now.
npm install
npm run build
```

## 3. Backend — host it FIRST (free, no card)

### Option A — Railway (try first)

A Railway trial account already exists (created 2026-12-15 via GitHub,
Danishdev85, no card, no project yet).

1. Sign in at railway.com with GitHub.
2. New Project > Deploy from GitHub repo > `Danishdev85/Noah` >
   Root Directory `server`.
3. Variables (paste only into Railway, never into chat or files):
   - `GEMINI_API_KEY` — from Google AI Studio, in the new Firebase project,
     Free tier. Create a key named "Gemini API Key" if there is none.
   - `GEMINI_MODEL=gemini-2.5-flash`
   - `ALLOWED_ORIGINS=http://localhost:5173,https://<new-project>.web.app`
   - `FIREBASE_SERVICE_ACCOUNT_JSON` — Firebase Console > Project settings >
     Service accounts > Generate new private key, paste the whole JSON as
     one line.
4. Deploy. Check `GET <railway-url>/api/health` — want
   `status: ok`, `authReady: true`, `geminiConfigured: true`.
   Note: free services sleep after a few idle minutes; the first chat after
   a quiet spell takes a few extra seconds to wake.

### Option B — Vercel Hobby (if Railway fails)

1. Sign in at vercel.com with GitHub (Hobby plan, free, no card).
2. Import `Danishdev85/Noah`, set the same four variables as above.
   The repo already contains `api/index.js` + `vercel.json`, which run the
   same Express app serverless (max 60s per call).
3. Deploy. The backend URL is `https://<project>.vercel.app`.
   Check `<url>/api/health` the same way.

## 4. Point the frontend at the backend and deploy hosting

```bash
cd client
# In .env set: VITE_API_URL=<backend URL from step 3, no trailing slash>
npm run build
cd ..
firebase use --add        # choose the new project from step 1
firebase deploy --only hosting
firebase deploy --only firestore:rules
```

The live URL is `https://<new-project>.web.app`.

## 5. Local dev (optional)

```bash
# Terminal 1 — backend
cd server && cp .env.example .env   # fill GEMINI_API_KEY
npm install && npm start            # http://localhost:4000/api/health
# Terminal 2 — frontend
cd client && npm run dev            # http://localhost:5173
```

## 6. Live test — actually use every feature

Sign in on the live site with a real account and, on the live site itself:

1. Dashboard loads after sign-in (Hello, stats, buttons, top bar, nav).
2. AI Chat: send "introduce yourself", then "hello", then a real question.
   A real Gemini reply must arrive. "Failed to fetch", a canned reply, or
   no reply = NOT working. Do not claim chat works until this passes.
3. Voice: tap the microphone (Chrome on desktop/laptop), speak, get a reply.
4. Memory: add "remember that my exam is on Monday", ask about it later.
5. Reminders: add one with a date/time, edit it, complete it, delete it.
6. Notes: add, edit, search, delete a note.
7. Daily Helper: prayer times load for Multan; emergency numbers listed.
8. Two devices: sign in on phone + laptop with the same account; a note
   added on one appears on the other without refresh.
9. Offline: turn internet off, in Chat type "show notes" and
   "add note test offline", turn internet back on, check the note syncs.
   An open-ended question offline must say full AI chat needs internet.

Only after all of the above pass is the build "working".

import { initializeApp } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';

const cfg = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
};
// Setup is complete only when a real (non-placeholder) API key and project are set.
export const firebaseConfigured = Boolean(cfg.apiKey && cfg.apiKey !== 'PASTE_FIREBASE_WEB_API_KEY_HERE' && cfg.projectId);

let app = null, auth = null, db = null;
if (firebaseConfigured) {
  app = initializeApp(cfg);
  auth = getAuth(app);
  db = getFirestore(app);
  // NOTE: no enableIndexedDbPersistence() here, on purpose.
  // That call caused blank loads in some browsers (notably iOS in-app
  // browsers, where IndexedDB access is restricted): persistence
  // initialisation can hang or reject, and Firestore listeners set up
  // against a half-initialised store never fire. Noah works online
  // without it; offline mode uses fixed rules plus data already loaded
  // in memory, and prayer times are cached in localStorage (see Helper).
}
export { app, auth, db };
// Backend URL. In local dev (vite dev server) localhost:4000 is the default.
// In a production build there is NO localhost fallback: the old build
// defaulted to http://localhost:4000 on the live site, so every AI chat
// request failed with "Failed to fetch" on a phone. If VITE_API_URL is
// not set in production, API_URL is '' and sendChatMessage() in pages.jsx
// shows a clear "backend not deployed yet" message instead of fetching
// localhost and inventing a reply.
export const API_URL = (import.meta.env.VITE_API_URL || (import.meta.env.DEV ? 'http://localhost:4000' : '')).replace(/\/$/, '');
export const backendConfigured = Boolean(API_URL);

// Firestore stores some fields as Timestamp objects (serverTimestamp()).
// Convert any Timestamp-like value to a plain millisecond number so
// `new Date(x)` / arithmetic on it can never throw "Invalid time value".
export function toMillis(v) {
  if (v == null) return null;
  if (typeof v === 'number') return v;
  if (typeof v.toMillis === 'function') { try { return v.toMillis(); } catch { return null; } }
  if (typeof v.seconds === 'number') return v.seconds * 1000;
  if (v instanceof Date) return v.getTime();
  return null;
}
export function normalizeDoc(d) {
  const data = d.data();
  const out = { id: d.id };
  for (const [k, v] of Object.entries(data || {})) {
    out[k] = (v && typeof v === 'object' && (typeof v.toMillis === 'function' || typeof v.seconds === 'number'))
      ? toMillis(v)
      : v;
  }
  return out;
}

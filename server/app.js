/* Noah backend — Express. Mandatory backend: protects the Gemini API key
   and verifies Firebase ID tokens. The frontend never calls Gemini directly.
   No secrets are committed; GEMINI_API_KEY comes from server/.env only. */
require('dotenv').config();
const express = require('express');
const cors = require('cors');
const admin = require('firebase-admin');

const app = express();
const PORT = process.env.PORT || 4000;
const GEMINI_MODEL = process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite';
const ALLOWED = (process.env.ALLOWED_ORIGINS || 'http://localhost:5173')
  .split(',').map(s => s.trim()).filter(Boolean);

app.use(cors({ origin: (origin, cb) => {
  if (!origin || ALLOWED.includes(origin)) return cb(null, true);
  return cb(new Error('Origin not allowed by CORS'));
}}));
app.use(express.json({ limit: '64kb' }));

// Firebase Admin: three ways, in order —
// 1. FIREBASE_SERVICE_ACCOUNT_JSON env var (paste the service-account JSON
//    as one line; this is how Railway / any host without ADC authenticates).
// 2. GOOGLE_APPLICATION_CREDENTIALS file path, if set.
// 3. Application Default Credentials where the host provides them.
// Token verification is skipped only when Admin cannot initialise — the
// server then clearly reports auth-unavailable instead of pretending to verify.
let adminReady = false;
try {
  const saJson = process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
  if (saJson) {
    admin.initializeApp({ credential: admin.credential.cert(JSON.parse(saJson)) });
  } else {
    admin.initializeApp({ credential: admin.credential.applicationDefault() });
  }
  adminReady = true;
} catch (e) { console.error('Firebase Admin init failed:', e.message); }

async function verifyToken(req, res, next) {
  const h = req.headers.authorization || '';
  const token = h.startsWith('Bearer ') ? h.slice(7) : null;
  if (!token) return res.status(401).json({ error: 'Sign in required. No Firebase ID token was sent.' });
  if (!adminReady) return res.status(503).json({ error: 'Authentication service is not configured on this server yet.' });
  try { req.user = await admin.auth().verifyIdToken(token); next(); }
  catch (e) { return res.status(401).json({ error: 'Invalid or expired sign-in. Please sign in again.' }); }
}

// Simple in-memory rate limit: 30 AI requests per user per minute.
const buckets = new Map();
function rateLimit(req, res, next) {
  const now = Date.now(); const key = req.user.uid;
  const b = buckets.get(key) || [];
  const fresh = b.filter(t => now - t < 60000);
  if (fresh.length >= 30) return res.status(429).json({ error: 'Too many requests. Please wait a minute and try again.' });
  fresh.push(now); buckets.set(key, fresh); next();
}

app.get('/api/health', (req, res) => res.json({
  status: 'ok', service: 'noah-backend', authReady: adminReady,
  geminiConfigured: Boolean(process.env.GEMINI_API_KEY),
  model: GEMINI_MODEL, time: new Date().toISOString()
}));

const SYSTEM_PROMPT = `You are Noah, a helpful English-only personal assistant. Answer in clear, simple English.
Use the personal memory facts provided only when relevant. Never invent facts about the user.
If a fact is not in memory and you do not know it, say so clearly instead of guessing.
Keep answers short and useful unless the user asks for detail.`;

async function callGemini(prompt) {
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw Object.assign(new Error('Gemini API key is not configured on the server.'), { status: 503 });
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(GEMINI_MODEL)}:generateContent?key=${encodeURIComponent(key)}`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 45000);
  try {
    const r = await fetch(url, { method: 'POST', signal: controller.signal,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ systemInstruction: { parts: [{ text: SYSTEM_PROMPT }] },
        contents: [{ parts: [{ text: prompt }] }] }) });
    const data = await r.json().catch(() => ({}));
    if (!r.ok) {
      const msg = data?.error?.message || `Gemini request failed (HTTP ${r.status}).`;
      throw Object.assign(new Error(msg), { status: r.status === 429 ? 429 : 502 });
    }
    const text = data?.candidates?.[0]?.content?.parts?.map(p => p.text || '').join('').trim();
    if (!text) throw Object.assign(new Error('Gemini returned an empty reply.'), { status: 502 });
    return text;
  } finally { clearTimeout(timer); }
}

app.post('/api/chat', verifyToken, rateLimit, async (req, res) => {
  const message = String(req.body?.message || '').trim();
  const memory = Array.isArray(req.body?.memory) ? req.body.memory.slice(0, 30) : [];
  if (!message) return res.status(400).json({ error: 'Message is empty.' });
  if (message.length > 4000) return res.status(400).json({ error: 'Message is too long. Please keep it under 4000 characters.' });
  const memoryText = memory.length
    ? 'Personal memory about this user (use only when relevant):\n' + memory.map(m => '- ' + m).join('\n') + '\n\n'
    : '';
  try {
    const reply = await callGemini(memoryText + 'User: ' + message);
    res.json({ reply });
  } catch (e) {
    console.error('chat error:', e.message);
    res.status(e.status || 500).json({ error: e.message || 'AI chat failed. Please try again.' });
  }
});

app.use((req, res) => res.status(404).json({ error: 'Route not found.' }));

// Exported for Vercel serverless (api/index.js) as well as Railway/long-running hosts.
module.exports = app;
module.exports.adminReady = () => adminReady;

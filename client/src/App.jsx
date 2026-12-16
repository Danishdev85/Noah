import { useEffect, useMemo, useRef, useState } from 'react';
import { auth, db, firebaseConfigured, API_URL, normalizeDoc } from './lib/firebase.js';
import { parseOfflineCommand } from './lib/offline.js';
import { EMERGENCY_NUMBERS } from './lib/emergency.js';
import { Chat, Voice, Memory, Reminders, Notes, Helper, Settings } from './pages.jsx';
import {
  onAuthStateChanged, signInWithEmailAndPassword, createUserWithEmailAndPassword,
  signOut, sendPasswordResetEmail, updateProfile,
} from 'firebase/auth';
import {
  collection, addDoc, deleteDoc, doc, onSnapshot, orderBy, query,
  serverTimestamp, setDoc, updateDoc,
} from 'firebase/firestore';

const CITIES = ['Multan', 'Lahore', 'Karachi', 'Islamabad', 'Rawalpindi', 'Faisalabad', 'Peshawar', 'Quetta'];
const PRAYER_NAMES = ['Fajr', 'Sunrise', 'Dhuhr', 'Asr', 'Maghrib', 'Isha'];

function Icon({ d, size = 20 }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={d} /></svg>;
}
const ICONS = {
  chat: 'M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z',
  grid: 'M3 3h7v7H3zM14 3h7v7h-7zM14 14h7v7h-7zM3 14h7v7H3z',
  note: 'M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8zM14 2v6h6M9 13h6M9 17h6',
  bell: 'M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9M13.7 21a2 2 0 0 1-3.4 0',
  brain: 'M12 2a7 7 0 0 0-7 7c0 2.4 1.2 4.2 2.6 5.4V19a2 2 0 0 0 2 2h4.8a2 2 0 0 0 2-2v-4.6C17.8 13.2 19 11.4 19 9a7 7 0 0 0-7-7zM9 22h6',
  sun: 'M12 17a5 5 0 1 0 0-10 5 5 0 0 0 0 10zM12 1v2M12 21v2M4.2 4.2l1.4 1.4M18.4 18.4l1.4 1.4M1 12h2M21 12h2M4.2 19.8l1.4-1.4M18.4 5.6l1.4-1.4',
  mic: 'M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3zM19 10v2a7 7 0 0 1-14 0v-2M12 19v4',
  send: 'M22 2L11 13M22 2l-7 20-4-9-9-4 20-7z',
  plus: 'M12 5v14M5 12h14',
  trash: 'M3 6h18M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6',
  phone: 'M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.13.96.36 1.9.7 2.8a2 2 0 0 1-.45 2.1L8.1 9.9a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.45c.9.34 1.84.57 2.8.7A2 2 0 0 1 22 16.9z',
  check: 'M20 6L9 17l-5-5',
  user: 'M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z',
  logout: 'M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9',
  bolt: 'M13 2L3 14h9l-1 8 10-12h-9l1-8z',
  search: 'M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM21 21l-4.35-4.35',
  play: 'M5 3l14 9-14 9V3z',
  stop: 'M6 6h12v12H6z',
};

function useOnline() {
  const [online, setOnline] = useState(navigator.onLine);
  useEffect(() => {
    const on = () => setOnline(true), off = () => setOnline(false);
    window.addEventListener('online', on); window.addEventListener('offline', off);
    return () => { window.removeEventListener('online', on); window.removeEventListener('offline', off); };
  }, []);
  return online;
}

export default function App() {
  const online = useOnline();
  const [user, setUser] = useState(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [page, setPage] = useState('dashboard');
  useEffect(() => { try { window.scrollTo({ top: 0 }); } catch {} }, [page]);
  const [notes, setNotes] = useState([]);
  const [reminders, setReminders] = useState([]);
  const [memory, setMemory] = useState([]);
  const [chats, setChats] = useState([]);
  const [activeChat, setActiveChat] = useState(null);
  const [syncState, setSyncState] = useState('Synced');
  const [initialSyncDone, setInitialSyncDone] = useState(false);
  const [lastSynced, setLastSynced] = useState(null);
  const [city, setCity] = useState('Multan');
  const [firstName, setFirstName] = useState('');
  const [theme, setThemeState] = useState(() => { try { return localStorage.getItem('noah-theme') || 'dark'; } catch { return 'dark'; } });
  const resolveTheme = (v) => v === 'system' ? (window.matchMedia && window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark') : v;
  const setTheme = (v) => { setThemeState(v); try { localStorage.setItem('noah-theme', v); } catch {} document.documentElement.setAttribute('data-theme', resolveTheme(v)); };
  useEffect(() => { document.documentElement.setAttribute('data-theme', resolveTheme(theme)); }, [theme]);
  useEffect(() => { if (theme !== 'system' || !window.matchMedia) return; const mq = window.matchMedia('(prefers-color-scheme: light)'); const on = () => document.documentElement.setAttribute('data-theme', resolveTheme('system')); mq.addEventListener('change', on); return () => mq.removeEventListener('change', on); }, [theme]);
  const [prayer, setPrayer] = useState(null);
  const [prayerDate, setPrayerDate] = useState('');

  useEffect(() => {
    if (!firebaseConfigured) { setAuthLoading(false); return; }
    // If Firebase Auth never answers (slow/blocked network), do not leave
    // the user stuck on "Loading Noah..." forever. Show the signup screen.
    const t = setTimeout(() => setAuthLoading(false), 6000);
    const unsub = onAuthStateChanged(auth, u => { setUser(u); setAuthLoading(false); clearTimeout(t); }, () => { setAuthLoading(false); clearTimeout(t); });
    return () => { clearTimeout(t); unsub(); };
  }, []);

  useEffect(() => {
    if (!user || !db) return;
    setFirstName('');
    setSyncState('Syncing');
    const base = `users/${user.uid}`;
    // Each listener is set up independently: if one query fails (for
    // example a missing index or a denied read), the others still work
    // and the app never blanks. A failed listener only marks sync Offline.
    const subs = [];
    const fired = new Set();
    const listen = (q, set, name) => {
      try {
        subs.push(onSnapshot(q,
          s => { try { set(s.docs.map(normalizeDoc)); setSyncState('Synced'); if (name) { fired.add(name); if (fired.size >= 3) setInitialSyncDone(true); } setLastSynced(new Date()); } catch { setSyncState('Offline'); } },
          () => setSyncState('Offline')));
      } catch { setSyncState('Offline'); }
    };
    listen(query(collection(db, base, 'notes'), orderBy('updatedAt', 'desc')), setNotes, 'notes');
    listen(query(collection(db, base, 'reminders'), orderBy('dueAt', 'asc')), setReminders, 'reminders');
    listen(query(collection(db, base, 'memory'), orderBy('createdAt', 'desc')), setMemory, 'memory');
    listen(query(collection(db, base, 'chats'), orderBy('updatedAt', 'desc')), setChats);
    try {
      subs.push(onSnapshot(doc(db, base, 'profile'),
        s => { try { if (s.data()?.city) setCity(s.data().city); if (s.data()?.firstName) setFirstName(s.data().firstName); else if (user.displayName) setFirstName(user.displayName.split(' ')[0]); else setFirstName(nameFromEmail(user.email)); } catch {} },
        () => {}));
    } catch {}
    return () => subs.forEach(u => { try { u(); } catch {} });
  }, [user]);

  const col = (name) => collection(db, `users/${user.uid}`, name);
  const addNote = async (body) => { if (!db || !user) return; await addDoc(col('notes'), { title: body.slice(0, 60), body, createdAt: serverTimestamp(), updatedAt: serverTimestamp() }); };
  const addReminder = async (title) => { if (!db || !user) return; await addDoc(col('reminders'), { title, dueAt: null, completed: false, createdAt: serverTimestamp() }); };

  if (!firebaseConfigured) return <SetupNeeded />;
  if (authLoading) return <div className="center"><div className="loader" /><p>Loading Noah…</p></div>;
  if (!user) return <AuthScreen />;

  const pages = { dashboard: 'Dashboard', chat: 'AI Chat', voice: 'Voice', memory: 'Memory', reminders: 'Reminders', notes: 'Notes', helper: 'Daily Helper', settings: 'Settings' };
  return (
    <div className="shell">
      <header className="topbar">
        <div className="brand"><img className="brand-logo" src="/noah-logo.png" alt="Noah logo" /><div><strong>Noah</strong><span>Natural Online Assistant Hub</span></div></div>
        <button className="status" title="Tap to switch light / dark mode" onClick={() => setTheme(resolveTheme(theme) === 'dark' ? 'light' : 'dark')}><span className={'dot ' + (online ? 'on' : 'off')} /><span>{online ? (syncState === 'Synced' ? 'Synced across devices' + (lastSynced ? ' · ' + lastSynced.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true }) : '') : 'Syncing…') : 'Offline — changes will sync later'}</span><span aria-hidden="true">{resolveTheme(theme) === 'dark' ? '☾' : '☀'}</span></button>
      </header>
      {!online && <div className="offline-banner">You are offline. AI chat needs internet. Fixed offline commands still work in Chat: show notes, add note, show reminders, emergency numbers, prayer times, help.</div>}
      <div className="layout">
        <nav className="sidebar">
          {Object.entries(pages).map(([k, label]) => (
            <button key={k} className={page === k ? 'active' : ''} onClick={() => setPage(k)}>
              <Icon d={ICONS[k === 'dashboard' ? 'grid' : k === 'chat' ? 'chat' : k === 'voice' ? 'mic' : k === 'memory' ? 'brain' : k === 'reminders' ? 'bell' : k === 'notes' ? 'note' : k === 'helper' ? 'sun' : 'user']} />{label}
            </button>
          ))}
          <button className="logout" onClick={() => signOut(auth)}><Icon d={ICONS.logout} />Sign out</button>
        </nav>
        <main className="main">
          {page === 'dashboard' && <Dashboard user={user} notes={notes} reminders={reminders} memory={memory} chats={chats} go={setPage} online={online} syncing={!initialSyncDone} lastSynced={lastSynced} firstName={firstName} />}
          {page === 'chat' && <Chat user={user} chats={chats} activeChat={activeChat} setActiveChat={setActiveChat} notes={notes} reminders={reminders} memory={memory} addNote={addNote} addReminder={addReminder} prayerText={prayer ? prayerText(prayer, city) : ''} online={online} syncing={!initialSyncDone} />}
          {page === 'voice' && <Voice user={user} chats={chats} setActiveChat={setActiveChat} memory={memory} online={online} />}
          {page === 'memory' && <Memory memory={memory} user={user} />}
          {page === 'reminders' && <Reminders reminders={reminders} user={user} />}
          {page === 'notes' && <Notes notes={notes} user={user} />}
          {page === 'helper' && <Helper city={city} setCity={setCity} user={user} prayer={prayer} setPrayer={setPrayer} prayerDate={prayerDate} setPrayerDate={setPrayerDate} online={online} />}
          {page === 'settings' && <Settings user={user} city={city} firstName={firstName} setFirstName={setFirstName} theme={theme} setTheme={setTheme} />}
        </main>
      </div>
      <nav className="bottomnav">
        {['dashboard', 'chat', 'voice', 'notes', 'reminders', 'helper', 'settings'].map(k => (
          <button key={k} className={page === k ? 'active' : ''} onClick={() => setPage(k)}>
            <Icon d={ICONS[k === 'dashboard' ? 'grid' : k === 'chat' ? 'chat' : k === 'voice' ? 'mic' : k === 'notes' ? 'note' : k === 'reminders' ? 'bell' : k === 'settings' ? 'user' : 'sun']} />
            <span>{k === 'dashboard' ? 'Home' : k === 'helper' ? 'Helper' : k === 'settings' ? 'Settings' : k[0].toUpperCase() + k.slice(1)}</span>
          </button>
        ))}
      </nav>
    </div>
  );
}

// Best-effort first name for accounts created before signup asked for a
// name: take the first word of the email address, without any numbers.
function nameFromEmail(email) {
  const local = (email || '').split('@')[0];
  const cleaned = local.replace(/[0-9]+/g, ' ').replace(/[^A-Za-z ]/g, ' ').trim();
  const first = cleaned.split(/\s+/)[0] || '';
  return first ? first[0].toUpperCase() + first.slice(1) : '';
}

function prayerText(prayer, city) {
  return `Prayer times for ${city} (${prayer.date}): ` + PRAYER_NAMES.map(n => `${n} ${prayer.timings[n]}`).join(', ');
}

function SetupNeeded() {
  return <div className="setup"><div className="card setup-card">
    <img className="brand-logo" src="/noah-logo.png" alt="Noah logo" />
    <h1>Noah needs setup</h1>
    <p>Firebase web configuration is not filled in yet. Noah will not pretend that sync works without it.</p>
    <ol><li>Copy <code>client/.env.example</code> to <code>client/.env</code>.</li><li>Fill the Firebase values from Firebase Console, Project settings, Your apps (Web app), for your NEW Firebase project (the old noah-assistant-hub project was deleted).</li><li>Set <code>VITE_API_URL</code> to your backend URL.</li><li>Restart the client with <code>npm run dev</code>.</li></ol>
    <p className="muted">Backend also needs <code>server/.env</code> with <code>GEMINI_API_KEY</code>. Full steps are in <code>SETUP.md</code>.</p>
  </div></div>;
}

function AuthScreen() {
  const [mode, setMode] = useState('signup');
  const [name, setName] = useState('');
  const [email, setEmail] = useState(''); const [password, setPassword] = useState('');
  const [error, setError] = useState(''); const [info, setInfo] = useState(''); const [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e.preventDefault(); setError(''); setInfo(''); setBusy(true);
    try {
      if (mode === 'signup') {
        if (password.length < 8) { setError('Password must be at least 8 characters long.'); setBusy(false); return; }
        if (!/[^A-Za-z0-9]/.test(password)) { setError('Password must include at least one special character, like ! @ # $ % & *.'); setBusy(false); return; }
      }
      if (mode === 'login') await signInWithEmailAndPassword(auth, email.trim(), password);
      else {
        const firstName = name.trim().split(' ')[0];
        const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
        try { await updateProfile(cred.user, { displayName: name.trim() }); } catch {}
        try { await setDoc(doc(db, `users/${cred.user.uid}/profile`), { firstName }, { merge: true }); } catch {}
      }
    } catch (err) { setError(friendlyAuthError(err.code, mode)); } finally { setBusy(false); }
  };
  const reset = async () => {
    if (!email.trim()) { setError('Enter your email first, then use reset password.'); return; }
    try { await sendPasswordResetEmail(auth, email.trim()); setInfo('Password reset email sent. Check your inbox.'); }
    catch (err) { setError(friendlyAuthError(err.code, 'login')); }
  };
  return <div className="auth"><div className="auth-grid">
    <div className="auth-hero">
      <img className="hero-logo" src="/noah-logo.png" alt="Noah — Natural Online Assistant Hub" />
      <div className="auth-hero-inner">
        <h1>N.O.A.H<br /><span>Natural Online<br />Assistant Hub</span></h1>
        <p>Your personal assistant hub. Chat, remember, plan and stay organised — synced across every device you own.</p>
        <div className="hero-features">
          <div className="hero-feature"><Icon d={ICONS.grid} /><div><strong>Sync across devices</strong><span>Notes, reminders, memory and chats follow you from phone to laptop.</span></div></div>
          <div className="hero-feature"><Icon d={ICONS.chat} /><div><strong>AI chat that remembers</strong><span>English AI chat powered by Gemini, with your saved memory in context.</span></div></div>
          <div className="hero-feature"><Icon d={ICONS.bolt} /><div><strong>Works offline too</strong><span>Fixed offline commands for notes, reminders, prayer times and emergencies.</span></div></div>
        </div>
      </div>
    </div>
    <div className="auth-card card">
      <img className="brand-logo" src="/noah-logo.png" alt="Noah logo" />
      <h2>{mode === 'signup' ? 'Create your account' : 'Welcome back to Noah'}</h2><p className="muted">{mode === 'signup' ? 'First time here? Create your Noah account, then sign in anytime to sync chats, notes, reminders and memory across your devices.' : 'Sign in to sync chats, notes, reminders and memory across your devices.'}</p>
      <div className="tabs"><button className={mode === 'signup' ? 'active' : ''} onClick={() => setMode('signup')}>Create account</button><button className={mode === 'login' ? 'active' : ''} onClick={() => setMode('login')}>Sign in</button></div>
      <p className="muted small" style={{marginTop: 8}}>{mode === 'signup' ? 'Already have an account? Tap Sign in above.' : 'New to Noah? Tap Create account above to sign up first.'}</p>
      <form onSubmit={submit}>
        {mode === 'signup' && <label>First name<input type="text" required value={name} onChange={e => setName(e.target.value)} placeholder="Your first name" autoComplete="given-name" /></label>}
        <label>Email<input type="email" required value={email} onChange={e => setEmail(e.target.value)} placeholder="you@example.com" autoComplete="email" /></label>
        <label>Password<input type="password" required minLength={mode === 'signup' ? 8 : 6} value={password} onChange={e => setPassword(e.target.value)} placeholder={mode === 'signup' ? 'At least 8 characters, with a special character' : 'Your password'} autoComplete={mode === 'login' ? 'current-password' : 'new-password'} /></label>
        {mode === 'signup' && <p className="muted small" style={{marginTop: -6}}>Password needs at least 8 characters and one special character, like ! @ # $ % &amp; *.</p>}
        {error && <p className="error">{error}</p>}{info && <p className="ok">{info}</p>}
        <button className="btn primary full" disabled={busy}>{busy ? 'Please wait…' : mode === 'login' ? 'Sign in' : 'Create account'}</button>
      </form>
      {mode === 'login' && <button className="link" onClick={reset}>Forgot password? Send reset email</button>}
      <p className="muted small">Your data is stored in Firebase under your own account. Noah never shares it with other users.</p>
    </div>
  </div></div>;
}
function friendlyAuthError(code, mode = 'login') {
  if (code === 'auth/invalid-credential' || code === 'auth/wrong-password') return 'Email or password is incorrect.';
  if (code === 'auth/user-not-found') return 'No account found for this email.';
  if (code === 'auth/email-already-in-use') return 'An account already exists for this email. Please sign in.';
  if (code === 'auth/weak-password') return 'Password is too weak. Use at least 8 characters with a special character.';
  if (code === 'auth/invalid-email') return 'Please enter a valid email address.';
  if (code === 'auth/too-many-requests') return 'Too many attempts. Please wait and try again.';
  if (code === 'auth/network-request-failed') return 'No internet connection. Check your connection and try again.';
  return mode === 'signup' ? 'Account creation failed. Please try again.' : 'Sign-in failed. Please try again.';
}

function Dashboard({ user, notes, reminders, memory, chats, go, online, syncing, lastSynced, firstName }) {
  const due = reminders.filter(r => !r.completed);
  const nowPKT = new Date(new Date().toLocaleString('en-US', { timeZone: 'Asia/Karachi' }));
  const hour = nowPKT.getHours();
  const greeting = hour < 5 ? 'Good night' : hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
  const nextReminder = due[0];
  return <div>
    <section className="hero-section">
      <div className="hero-glow" aria-hidden="true" />
      <div className="hero-glow2" aria-hidden="true" />
      <img className="hero-logo" src="/noah-logo.png" alt="Noah logo" />
      <div className="hero-copy">
        <h2>{greeting}{firstName ? <>, <span className="hero-name">{firstName}</span></> : ''}</h2>
        <p className="hero-sub">Your assistant hub, synced across devices. {online ? 'You are online.' : 'You are offline. Fixed commands still work.'}</p>
        {nextReminder && <p className="hero-next">Next: <strong>{nextReminder.title}</strong></p>}
      </div>
      <div className="hero-actions">
        <button className="btn primary" onClick={() => go('chat')}>Open AI Chat</button>
        <button className="btn" onClick={() => go('voice')}>Talk to Noah</button>
        <button className="btn" onClick={() => go('notes')}>New note</button>
      </div>
    </section>
    {syncing ? <div className="card" style={{marginTop: 18}}><div className="loader" style={{margin: 0}} /><p className="muted" style={{marginTop: 10}}>Syncing your data across devices…</p></div> : <>
    <div className="stats">
      <button className="stat card" onClick={() => go('notes')}><strong>{notes.length}</strong><span>Notes</span></button>
      <button className="stat card" onClick={() => go('reminders')}><strong>{due.length}</strong><span>Open reminders</span></button>
      <button className="stat card" onClick={() => go('memory')}><strong>{memory.length}</strong><span>Memory items</span></button>
    </div>
    {lastSynced && <p className="muted small">Last synced {lastSynced.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true })}</p>}
    </>}
    <div className="grid2">
      <div className="card"><h3>Next reminders</h3>{due.slice(0, 3).length ? due.slice(0, 3).map(r => <p key={r.id} className="rowline">{r.title}</p>) : <p className="muted">No open reminders. Add one from Reminders.</p>}<button className="btn" onClick={() => go('reminders')}>Open Reminders</button></div>
      <div className="card"><h3>Start chatting</h3><p className="muted">Ask Noah anything in English. Replies use your saved memory when it is relevant.</p><button className="btn primary" onClick={() => go('chat')}>Open AI Chat</button></div>
    </div>
    {!syncing && notes.length === 0 && reminders.length === 0 && memory.length === 0 && (chats || []).length === 0 && (
      <div className="card" style={{marginTop: 16}}><h3>Welcome to Noah, get started in 1 minute</h3>
        <p className="muted">Your account is new, so there is nothing saved yet. That is why this page looks empty. Try these three things:</p>
        <p>1. Open AI Chat and ask Noah anything in English.</p>
        <p>2. Add a note, for example your class timetable or an idea.</p>
        <p>3. Add a reminder, for example an assignment due date.</p>
        <p className="muted">Everything you save syncs to your other devices when you sign in with the same account.</p>
        <button className="btn primary" onClick={() => go('chat')}>Start with AI Chat</button>{' '}
        <button className="btn" onClick={() => go('notes')}>Add your first note</button>
      </div>
    )}
  </div>;
}

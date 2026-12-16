import { useEffect, useMemo, useRef, useState } from 'react';
import { auth, db, API_URL } from './lib/firebase.js';
import { signOut } from 'firebase/auth';
import { parseOfflineCommand } from './lib/offline.js';
import { EMERGENCY_NUMBERS, OFFLINE_FAQ } from './lib/emergency.js';
import { speakEnglish, stopSpeaking as stopSpeakingVoice, ttsSupported, getVoicePref, setVoicePref, getVoiceCategory, getVoiceId, setVoiceId, getVoiceRate, setVoiceRate, getVoicePitch, setVoicePitch, getAutoSpeak, setAutoSpeak, describeVoice, getAllVoices, listVoices, voiceGender, previewVoice } from './lib/voice.js';
import { relevantMemory } from './lib/memory.js';
import { collection, addDoc, deleteDoc, doc, getDocs, orderBy, query, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';

export const CITIES = ['Multan', 'Lahore', 'Karachi', 'Islamabad', 'Rawalpindi', 'Faisalabad', 'Peshawar', 'Quetta'];
export const PRAYER_NAMES = ['Fajr', 'Sunrise', 'Dhuhr', 'Asr', 'Maghrib', 'Isha'];
export function Icon({ d, size = 20 }) { return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={d} /></svg>; }
export const ICONS = {
  mic: 'M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3zM19 10v2a7 7 0 0 1-14 0v-2M12 19v4',
  send: 'M22 2L11 13M22 2l-7 20-4-9-9-4 20-7z', plus: 'M12 5v14M5 12h14',
  trash: 'M3 6h18M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6',
  phone: 'M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.13.96.36 1.9.7 2.8a2 2 0 0 1-.45 2.1L8.1 9.9a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.45c.9.34 1.84.57 2.8.7A2 2 0 0 1 22 16.9z',
  check: 'M20 6L9 17l-5-5', search: 'M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM21 21l-4.35-4.35',
  play: 'M5 3l14 9-14 9V3z', stop: 'M6 6h12v12H6z',
};
const col = (user, name) => collection(db, `users/${user.uid}`, name);

export async function sendChatMessage({ user, message, memory, activeChat, setActiveChat }) {
  if (!API_URL) throw new Error('AI chat backend is not deployed yet. The backend has not been hosted, so Noah cannot reach Gemini. Please deploy the backend first (see SETUP.md) — do not retry until then.');
  const token = await user.getIdToken();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 60000);
  let res;
  try {
    res = await fetch(`${API_URL}/api/chat`, { method: 'POST', signal: controller.signal, headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }, body: JSON.stringify({ message, memory: relevantMemory(message, memory).slice(0, 10).map(m => m.text) }) });
  } catch (e) {
    if (e.name === 'AbortError') throw new Error('AI chat timed out after 60 seconds. The backend may be waking up — please try again.');
    throw new Error('Could not reach the AI backend. Check your internet connection and that the backend is running, then try again.');
  } finally { clearTimeout(timer); }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Chat failed (HTTP ${res.status}).`);
  if (!data.reply) throw new Error('The backend returned an empty reply. Please try again.');
  return data.reply;
}
export async function saveChatTurn(user, chatId, setActiveChat, userText, replyText) {
  let id = chatId;
  if (!id) {
    const ref = await addDoc(col(user, 'chats'), { title: userText.slice(0, 120), messages: [], createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
    id = ref.id; setActiveChat(id);
  }
  const snap = await getDocs(query(collection(db, `users/${user.uid}/chats/${id}/messages`), orderBy('createdAt', 'asc')));
  const existing = snap.docs.map(d => d.data());
  const next = [...existing, { role: 'user', text: userText, createdAt: Date.now() }, { role: 'assistant', text: replyText, createdAt: Date.now() + 1 }];
  // Store messages as a subcollection for clean structure; also keep a cached copy on the chat doc.
  await addDoc(collection(db, `users/${user.uid}/chats/${id}/messages`), { role: 'user', text: userText, createdAt: serverTimestamp() });
  await addDoc(collection(db, `users/${user.uid}/chats/${id}/messages`), { role: 'assistant', text: replyText, createdAt: serverTimestamp() });
  await updateDoc(doc(db, `users/${user.uid}/chats`, id), { messages: next.slice(-40), updatedAt: serverTimestamp() });
  return id;
}

// Voice picker: category Male / Female / All, every English voice on this
// device by name, preview, speed and pitch. Choice applies immediately,
// in Chat and in Voice, and is saved on this device.
export function VoicePicker() {
  const [category, setCategory] = useState(getVoiceCategory());
  const [voiceId, setVoiceIdState] = useState(getVoiceId());
  const [rate, setRateState] = useState(getVoiceRate());
  const [pitch, setPitchState] = useState(getVoicePitch());
  const [voices, setVoices] = useState(getAllVoices());
  useEffect(() => {
    const load = () => setVoices(getAllVoices());
    load();
    if (typeof window !== 'undefined' && window.speechSynthesis) {
      window.speechSynthesis.onvoiceschanged = load;
      const timer = setTimeout(load, 500);
      return () => { window.speechSynthesis.onvoiceschanged = null; clearTimeout(timer); };
    }
  }, []);
  const shown = category === 'all' ? voices : voices.filter(v => voiceGender(v) === category);
  const currentId = voiceId || '';
  const pitchVal = pitch === null ? '' : pitch;
  return <div className="card"><h3>Voice</h3>
    <label>Category
      <select value={category} onChange={e => { const c = e.target.value; setCategory(c); setVoicePref(c === 'all' ? 'auto' : c); setVoiceId(''); setVoiceIdState(''); }}>
        <option value="male">Male voices</option>
        <option value="female">Female voices</option>
        <option value="all">All voices on this device</option>
      </select>
    </label>
    <label>Voice
      <select value={currentId} onChange={e => { setVoiceId(e.target.value); setVoiceIdState(e.target.value); }}>
        <option value="">Best {category === 'all' ? 'English' : category} voice (automatic)</option>
        {shown.map(v => <option key={v.voiceURI || v.name} value={v.voiceURI || v.name}>{v.name} ({v.lang}){voiceGender(v) !== 'unknown' ? ' — ' + voiceGender(v) : ''}</option>)}
      </select>
    </label>
    {shown.length === 0 && <p className="muted small">No {category} voice is offered on this device. Try All voices, or another device.</p>}
    <label>Speed — {rate.toFixed(2)}x
      <input type="range" min="0.8" max="1.3" step="0.05" value={rate} onChange={e => { const r = parseFloat(e.target.value); setRateState(r); setVoiceRate(r); }} />
    </label>
    <label>Pitch — {pitchVal === '' ? 'automatic' : pitchVal}
      <input type="range" min="0.7" max="1.3" step="0.05" value={pitchVal === '' ? 1 : pitchVal} onChange={e => { const n = parseFloat(e.target.value); setPitchState(n); setVoicePitch(n); }} />
    </label>
    <div className="row">
      <button className="btn" type="button" onClick={() => previewVoice(currentId)}>Preview voice</button>
      <button className="btn" type="button" onClick={() => { stopSpeakingVoice(); }}>Stop</button>
    </div>
    <p className="muted small">Current voice: {describeVoice()}</p>
    <p className="muted small">Voices come from this device and browser, free. The best fluent ones are usually Google US English in Chrome, and the built-in voices on iPhone.</p>
  </div>;
}

export function Chat({ user, chats, activeChat, setActiveChat, notes, reminders, memory, addNote, addReminder, prayerText, online, syncing }) {
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [local, setLocal] = useState([]); // offline-only turns, shown until Firestore syncs
  const [speaking, setSpeaking] = useState(false);
  const [copied, setCopied] = useState('');
  const [fresh, setFresh] = useState(false); // true after New chat, until a message is sent
  const endRef = useRef(null);
  // FR-03: any typed-chat reply can be read aloud in English (TTS) in Noah's
  // masculine voice. See lib/voice.js for voice selection.
  const speak = (text) => {
    if (!speakEnglish(text, { onstart: () => setSpeaking(true), onend: () => setSpeaking(false), onerror: () => setSpeaking(false) })) {
      setError('Text-to-speech is not supported in this browser.');
    }
  };
  const stopSpeaking = () => { stopSpeakingVoice(); setSpeaking(false); };
  const current = chats.find(c => c.id === activeChat);
  // Auto-open the most recent chat after reload — but never after New chat.
  // Pressing New chat must leave the screen empty, not reopen the old chat.
  useEffect(() => { if (!activeChat && chats.length && !fresh) setActiveChat(chats[0].id); }, [chats.length, fresh]);
  // Dedupe: a reply shown immediately in local state must not appear twice
  // once Firestore syncs the saved copy of the same turn.
  const messages = (() => {
    const all = [...(current?.messages || []), ...local.filter(l => l.chatId === (activeChat || 'new'))];
    const seen = new Set();
    return all.filter(m => { const k = m.role + '|' + m.text; if (seen.has(k)) return false; seen.add(k); return true; });
  })();
  const initialCount = useRef(null);
  if (initialCount.current === null) initialCount.current = messages.length;
  useEffect(() => { if (messages.length > initialCount.current) { const el = endRef.current; if (el && el.parentElement) el.parentElement.scrollTop = el.parentElement.scrollHeight; } }, [messages.length, busy]);
  const newChat = () => { setActiveChat(null); setLocal([]); setError(''); setFresh(true); };

  const send = async (e) => {
    e?.preventDefault();
    const text = input.trim(); if (!text || busy) return;
    setFresh(false);
    stopSpeaking(); // barge-in: a new message interrupts Noah while speaking
    setInput(''); setError(''); setBusy(true);
    if (!online) {
      const result = parseOfflineCommand(text, { notes, reminders, memory, prayerText });
      if (result.type === 'addNote') { try { await addNote(result.note); } catch { setError('Note could not be saved. It will be saved when you are back online.'); } }
      if (result.type === 'addReminder') { try { await addReminder(result.reminder); } catch { setError('Reminder could not be saved yet.'); } }
      let reply = result.text;
      if (result.items) reply += '\n' + result.items.map(i => typeof i === 'string' ? '- ' + i : `- ${i.number} — ${i.service}: ${i.detail}`).join('\n');
      setLocal(l => [...l, { chatId: activeChat || 'new', role: 'user', text }, { chatId: activeChat || 'new', role: 'assistant', text: reply }]);
      setBusy(false); return;
    }
    // "remember that ..." is saved as memory, then confirmed in chat and saved
    // to chat history like any other turn (SRS FR-02/FR-04).
    const remember = text.match(/^remember that (.+)$/i);
    if (remember) {
      try {
        await addDoc(col(user, 'memory'), { text: remember[1].trim(), createdAt: serverTimestamp() });
        const confirm = `Saved to memory: ${remember[1].trim()}`;
        setLocal(l => [...l, { chatId: activeChat || 'new', role: 'user', text }, { chatId: activeChat || 'new', role: 'assistant', text: confirm }]);
        await saveChatTurn(user, activeChat, setActiveChat, text, confirm);
      }
      catch { setError('Could not save that memory. Please try again.'); }
      setBusy(false); return;
    }
    // SRS FR-05: "remind me to ..." / "add reminder ..." in chat actually
    // creates a reminder in Firestore (online), not just a Gemini text reply.
    const addRem = text.match(/^(?:remind me to|add reminder|add task)\s+(.+)$/i);
    if (addRem) {
      const title = addRem[1].trim();
      try {
        await addReminder(title);
        const confirm = `Reminder saved: ${title}. You can set its date and time in Reminders.`;
        setLocal(l => [...l, { chatId: activeChat || 'new', role: 'user', text }, { chatId: activeChat || 'new', role: 'assistant', text: confirm }]);
        await saveChatTurn(user, activeChat, setActiveChat, text, confirm);
      } catch { setError('Could not save that reminder. Please try again.'); }
      setBusy(false); return;
    }
    // SRS FR-05: asking Noah about upcoming reminders is answered from the
    // saved records, never invented. Handled locally, no Gemini call needed.
    if (/remind|upcoming|due|task/i.test(text) && !/add|remind me to/i.test(text)) {
      const open = reminders.filter(r => !r.completed).sort((a, b) => (a.dueAt || Infinity) - (b.dueAt || Infinity));
      const reply = open.length
        ? 'Your upcoming reminders:\n' + open.map(r => `- ${r.title}` + (r.dueAt ? ` (due ${new Date(r.dueAt).toLocaleString('en-US', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', hour12: true })})` : '')).join('\n')
        : 'You have no open reminders.';
      setLocal(l => [...l, { chatId: activeChat || 'new', role: 'user', text }, { chatId: activeChat || 'new', role: 'assistant', text: reply }]);
      try { await saveChatTurn(user, activeChat, setActiveChat, text, reply); } catch {}
      setBusy(false); return;
    }
    try {
      const reply = await sendChatMessage({ user, message: text, memory, activeChat, setActiveChat });
      // Show the reply at once — do not wait for the Firestore save to finish.
      // The save runs in the background; Firestore sync will replace the
      // local copy with the saved one, so there is no duplicate.
      setLocal(l => [...l, { chatId: activeChat || 'new', role: 'user', text }, { chatId: activeChat || 'new', role: 'assistant', text: reply }]);
      setBusy(false);
      saveChatTurn(user, activeChat, setActiveChat, text, reply).then(id => { if (id) setLocal(l => l.map(x => x.chatId === 'new' ? { ...x, chatId: id } : x)); }).catch(() => {});
      return;
    } catch (err) { setError(err.message); setLocal(l => [...l, { chatId: activeChat || 'new', role: 'user', text }]); }
    finally { setBusy(false); }
  };
  return <div className="chatwrap">
    <div className="chat-ambient" aria-hidden="true"><span className="orb o1" /><span className="orb o2" /><span className="orb o3" /></div>
    <div className="chathead"><h2>AI Chat</h2>{speaking && <button className="btn danger" onClick={stopSpeaking}><Icon d={ICONS.stop} size={14} />Stop speaking</button>}<button className="btn" onClick={newChat}>New chat</button></div>
    {!online && <p className="notice">Offline mode: AI chat is unavailable. Use fixed commands such as “show notes”, “add note Buy milk”, “emergency numbers” or “help”.</p>}
    <div className="messages">
      {syncing && !messages.length && <p className="muted">Syncing your chats…</p>}
      {!syncing && !messages.length && <p className="muted">Ask Noah anything in English. Try “remember that my exam is on Monday”, or ask a study question.</p>}
      {messages.map((m, i) => <div key={i} className={'msg ' + m.role}><div className="bubble">{m.text}{m.role === 'assistant' && <div className="row"><button className="btn small" onClick={() => speak(m.text)}><Icon d={ICONS.play} size={14} />Speak</button><button className="btn small" onClick={() => { try { navigator.clipboard.writeText(m.text); setCopied(m.text); setTimeout(() => setCopied(''), 1500); } catch {} }}>{copied === m.text ? 'Copied' : 'Copy'}</button>{speaking && <button className="btn small" onClick={stopSpeaking}><Icon d={ICONS.stop} size={14} />Stop</button>}</div>}</div></div>)}
      {busy && <div className="msg assistant"><div className="bubble"><span className="typing"><span /><span /><span /></span></div></div>}
      <div ref={endRef} />
    </div>
    {error && <p className="error">{error}</p>}
    <form className="composer" onSubmit={send}>
      <input value={input} onChange={e => setInput(e.target.value)} placeholder={online ? 'Message Noah in English…' : 'Offline command, e.g. show notes'} aria-label="Message Noah" />
      <button className="btn primary" type="submit" disabled={busy}><Icon d={ICONS.send} />Send</button>
    </form>
  </div>;
}

export function Voice({ user, chats, setActiveChat, memory, online }) {
  const [listening, setListening] = useState(false);
  const [transcript, setTranscript] = useState('');
  const [reply, setReply] = useState('');
  const [speaking, setSpeaking] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [autoSpeak, setAutoSpeakState] = useState(getAutoSpeak());
  const supported = typeof window !== 'undefined' && ('webkitSpeechRecognition' in window || 'SpeechRecognition' in window);
  // FR-03: Noah's voice is masculine — male voice preferred where offered,
  // slightly lower pitch, normal rate (see lib/voice.js).
  const speak = (text) => {
    if (!speakEnglish(text, { onstart: () => setSpeaking(true), onend: () => setSpeaking(false), onerror: () => setSpeaking(false) })) {
      setError('Text-to-speech is not supported in this browser. The text reply above is still fully usable.');
    }
  };
  const recRef = useRef(null);
  const startListening = () => {
    // Barge-in: tapping the mic stops Noah speaking first, then listens.
    stopSpeakingVoice(); setSpeaking(false);
    if (!supported) { setError('Speech recognition is not supported in this browser. Please type in AI Chat instead.'); return; }
    if (!online) { setError('Voice AI needs internet. Offline, use fixed text commands in AI Chat.'); return; }
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    const rec = new SR(); recRef.current = rec;
    rec.lang = 'en-US'; rec.interimResults = true; rec.maxAlternatives = 3;
    // Clearer understanding: take the best alternative, not just the first,
    // and only act on a final result, so half-heard words do not send.
    rec.onresult = (e) => {
      const last = e.results[e.results.length - 1];
      const best = Array.from(last).sort((a, b) => (b.confidence || 0) - (a.confidence || 0))[0];
      const t = Array.from(e.results).map(r => r[0].transcript).join('').trim();
      setTranscript(t);
      if (last.isFinal && best && best.transcript.trim()) { try { rec.stop(); } catch {} ask(best.transcript.trim()); }
    };
    rec.onerror = (ev) => { setListening(false); setError(ev.error === 'not-allowed' ? 'Microphone permission was denied. Allow the microphone in your browser settings and try again.' : 'Microphone could not be used. Check permission and try again, or type in AI Chat.'); };
    rec.onend = () => setListening(false);
    setError(''); setListening(true);
    try { rec.start(); } catch { setListening(false); }
  };
  const stopListening = () => { try { recRef.current?.stop(); } catch {} setListening(false); };
  const ask = async (text) => {
    if (!text.trim()) return; setBusy(true); setError('');
    try {
      const r = await sendChatMessage({ user, message: text, memory, activeChat: null, setActiveChat });
      setReply(r);
      // Voice turns are saved to chat history like typed turns (FR-02/FR-03).
      try { await saveChatTurn(user, null, setActiveChat, text, r); } catch {}
      if (autoSpeak) speak(r);
    }
    catch (err) { setError(err.message); } finally { setBusy(false); }
  };
  return <div>
    <h2>Voice Interaction</h2>
    <p className="muted">Speak in English. Noah converts speech to text, answers with Gemini through the backend, and can speak the reply back.</p>
    {!supported && <p className="notice">Speech recognition is not supported in this browser. Typed chat still works.</p>}
    {!ttsSupported() && <p className="notice">Text-to-speech is not supported in this browser. Replies are shown as text and remain fully usable.</p>}
    <div className="card">
      <label className="checkline"><input type="checkbox" checked={autoSpeak} onChange={e => { setAutoSpeakState(e.target.checked); setAutoSpeak(e.target.checked); }} /><span>Speak replies automatically after voice questions</span></label>
    </div>
    <VoicePicker />
    <div className="card voicecard">
      <button className={'micbtn ' + (listening ? 'on' : '')} onClick={listening ? stopListening : startListening} disabled={busy}><Icon d={ICONS.mic} size={28} /></button>
      <p>{listening ? 'Listening… speak now — tap the mic again to stop' : busy ? 'Noah is thinking…' : speaking ? 'Noah is speaking — tap Stop to interrupt' : 'Tap the microphone and speak'}</p>
      {transcript && <p><strong>You said:</strong> {transcript}</p>}
      {reply && <p><strong>Noah:</strong> {reply}</p>}
      {error && <p className="error">{error}</p>}
      <div className="row">
        <button className="btn" disabled={!reply} onClick={() => speak(reply)}><Icon d={ICONS.play} />Speak reply</button>
        <button className="btn" disabled={!speaking} onClick={() => { stopSpeakingVoice(); setSpeaking(false); }}><Icon d={ICONS.stop} />Stop</button>
      </div>
    </div>
  </div>;
}

export function Memory({ memory, user }) {
  const [text, setText] = useState(''); const [error, setError] = useState('');
  const [editing, setEditing] = useState(null); const [editText, setEditText] = useState('');
  const add = async (e) => { e.preventDefault(); if (!text.trim()) return; try { await addDoc(col(user, 'memory'), { text: text.trim(), createdAt: serverTimestamp() }); setText(''); } catch { setError('Could not save memory. Please try again.'); } };
  const saveEdit = async (id) => { if (!editText.trim()) { setError('Memory text cannot be empty.'); return; } await updateDoc(doc(db, `users/${user.uid}/memory`, id), { text: editText.trim() }); setEditing(null); };
  return <div>
    <h2>Personal Memory</h2><p className="muted">Facts Noah should remember, for example your exam date or class. Noah uses them only when relevant, and only in your account.</p>
    <form className="composer" onSubmit={add}><input value={text} onChange={e => setText(e.target.value)} placeholder="Remember that…" aria-label="Add memory" /><button className="btn primary" type="submit"><Icon d={ICONS.plus} />Add</button></form>
    {error && <p className="error">{error}</p>}
    <div className="list">{memory.length ? memory.map(m => <div className="card rowline" key={m.id}>
      {editing === m.id ? <><input value={editText} onChange={e => setEditText(e.target.value)} /><button className="btn" onClick={() => saveEdit(m.id)}>Save</button><button className="btn" onClick={() => setEditing(null)}>Cancel</button></>
      : <><span>{m.text}</span><span className="actions"><button className="btn small" onClick={() => { setEditing(m.id); setEditText(m.text); }}>Edit</button><button className="btn small danger" onClick={() => deleteDoc(doc(db, `users/${user.uid}/memory`, m.id))}><Icon d={ICONS.trash} size={16} /></button></span></>}
    </div>) : <p className="muted">No memory saved yet.</p>}</div>
  </div>;
}

export function Reminders({ reminders, user }) {
  const [title, setTitle] = useState(''); const [due, setDue] = useState('');
  const [error, setError] = useState('');
  const [editing, setEditing] = useState(null); const [editTitle, setEditTitle] = useState(''); const [editDue, setEditDue] = useState('');
  const [notifyState, setNotifyState] = useState(typeof Notification !== 'undefined' ? Notification.permission : 'unsupported');
  const add = async (e) => { e.preventDefault(); if (!title.trim()) { setError('Please write a reminder title first.'); return; } setError(''); await addDoc(col(user, 'reminders'), { title: title.trim(), dueAt: due ? new Date(due).getTime() : null, completed: false, createdAt: serverTimestamp() }); setTitle(''); setDue(''); };
  const toggle = async (r) => updateDoc(doc(db, `users/${user.uid}/reminders`, r.id), { completed: !r.completed });
  const saveEdit = async (r) => {
    if (!editTitle.trim()) { setError('Reminder title cannot be empty.'); return; }
    setError('');
    await updateDoc(doc(db, `users/${user.uid}/reminders`, r.id), { title: editTitle.trim(), dueAt: editDue ? new Date(editDue).getTime() : null });
    setEditing(null);
  };
  const fmt = (t) => { if (!t) return 'No date set'; const d = new Date(typeof t === 'number' ? t : (t?.toMillis ? t.toMillis() : t)); return isNaN(d.getTime()) ? 'No date set' : d.toLocaleString('en-US', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', hour12: true }); };
  const overdue = (r) => !r.completed && r.dueAt && r.dueAt < Date.now();
  const toLocalInput = (t) => { if (!t) return ''; const d = new Date(t); const p = (n) => String(n).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`; };
  const enableNotifications = async () => {
    if (typeof Notification === 'undefined') { setError('Notifications are not supported in this browser. Due reminders are still shown in the app.'); return; }
    const perm = await Notification.requestPermission();
    setNotifyState(perm);
  };
  // SRS FR-05: notify when a reminder becomes due, where supported and
  // permitted. Each due reminder notifies once (tracked on this device);
  // if notifications are blocked, the overdue state in the list is the fallback.
  useEffect(() => {
    if (typeof Notification === 'undefined' || Notification.permission !== 'granted') return;
    const check = () => {
      let seen = {};
      try { seen = JSON.parse(localStorage.getItem('noah-notified') || '{}'); } catch {}
      const now = Date.now();
      reminders.forEach(r => {
        if (!r.completed && r.dueAt && r.dueAt <= now && !seen[r.id]) {
          try { new Notification('Noah reminder', { body: r.title }); } catch {}
          seen[r.id] = true;
        }
      });
      try { localStorage.setItem('noah-notified', JSON.stringify(seen)); } catch {}
    };
    check();
    const timer = setInterval(check, 60000);
    return () => clearInterval(timer);
  }, [reminders]);
  const dueNow = reminders.filter(r => overdue(r));
  return <div>
    <h2>Reminders and Tasks</h2><p className="muted">Reminders sync across your devices. Due reminders are shown clearly here.</p>
    {notifyState === 'unsupported' ? <p className="notice">Notifications are not supported in this browser. Due reminders are still shown in the app.</p>
    : notifyState !== 'granted' && <p className="notice">Turn on notifications to be alerted when a reminder is due. <button className="btn small" onClick={enableNotifications}>Enable notifications</button></p>}
    {dueNow.length > 0 && <p className="error">Due now: {dueNow.map(r => r.title).join(', ')}</p>}
    <form className="composer wrap" onSubmit={add}>
      <input value={title} onChange={e => setTitle(e.target.value)} placeholder="Add a reminder" aria-label="Reminder title" />
      <input type="datetime-local" value={due} onChange={e => setDue(e.target.value)} aria-label="Due date and time" />
      <button className="btn primary" type="submit"><Icon d={ICONS.plus} />Add</button>
    </form>
    {error && <p className="error">{error}</p>}
    <div className="list">{reminders.length ? reminders.map(r => <div className={'card rowline ' + (overdue(r) ? 'overdue' : '')} key={r.id}>
      {editing === r.id ? <>
        <input value={editTitle} onChange={e => setEditTitle(e.target.value)} aria-label="Edit reminder title" />
        <input type="datetime-local" value={editDue} onChange={e => setEditDue(e.target.value)} aria-label="Edit due date and time" />
        <span className="actions"><button className="btn small" onClick={() => saveEdit(r)}>Save</button><button className="btn small" onClick={() => setEditing(null)}>Cancel</button></span>
      </> : <>
        <label className="checkline"><input type="checkbox" checked={!!r.completed} onChange={() => toggle(r)} /><span className={r.completed ? 'done' : ''}>{r.title}</span></label>
        <span className="muted small">{fmt(r.dueAt)}{overdue(r) ? ' — Overdue' : ''}</span>
        <span className="actions">
          <button className="btn small" onClick={() => { setEditing(r.id); setEditTitle(r.title); setEditDue(toLocalInput(r.dueAt)); }}>Edit</button>
          <button className="btn small danger" onClick={() => deleteDoc(doc(db, `users/${user.uid}/reminders`, r.id))}><Icon d={ICONS.trash} size={16} /></button>
        </span>
      </>}
    </div>) : <p className="muted">No reminders yet.</p>}</div>
  </div>;
}

export function Notes({ notes, user }) {
  const [body, setBody] = useState(''); const [search, setSearch] = useState('');
  const [editing, setEditing] = useState(null); const [editBody, setEditBody] = useState('');
  const [error, setError] = useState('');
  const filtered = useMemo(() => notes.filter(n => ((n.title || '') + ' ' + (n.body || '')).toLowerCase().includes(search.toLowerCase())), [notes, search]);
  const add = async (e) => { e.preventDefault(); if (!body.trim()) { setError('Please write something before adding a note.'); return; } setError(''); await addDoc(col(user, 'notes'), { title: body.trim().slice(0, 60), body: body.trim(), createdAt: serverTimestamp(), updatedAt: serverTimestamp() }); setBody(''); };
  return <div>
    <h2>Notes</h2><p className="muted">Notes sync across your devices and are available offline once loaded.</p>
    <form className="composer" onSubmit={add}><input value={body} onChange={e => setBody(e.target.value)} placeholder="Write a note…" aria-label="New note" /><button className="btn primary" type="submit"><Icon d={ICONS.plus} />Add</button></form>
    {error && <p className="error">{error}</p>}
    <div className="search"><Icon d={ICONS.search} /><input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search notes" aria-label="Search notes" /></div>
    <div className="notegrid">{filtered.length ? filtered.map(n => <div className="card note" key={n.id}>
      {editing === n.id ? <><textarea value={editBody} onChange={e => setEditBody(e.target.value)} rows={4} /><div className="row"><button className="btn" onClick={async () => { if (!editBody.trim()) { setError('Note text cannot be empty.'); return; } await updateDoc(doc(db, `users/${user.uid}/notes`, n.id), { body: editBody.trim(), title: editBody.trim().slice(0, 60), updatedAt: serverTimestamp() }); setEditing(null); }}>Save</button><button className="btn" onClick={() => setEditing(null)}>Cancel</button></div></>
      : <><p>{n.body}</p><div className="row"><button className="btn small" onClick={() => { setEditing(n.id); setEditBody(n.body); setError(''); }}>Edit</button><button className="btn small danger" onClick={() => deleteDoc(doc(db, `users/${user.uid}/notes`, n.id))}><Icon d={ICONS.trash} size={16} /></button></div></>}
    </div>) : <p className="muted">No notes found.</p>}</div>
  </div>;
}

// "05:12" -> "5:12 AM", "17:30" -> "5:30 PM". Times in Noah are shown
// the way they appear on a clock: 1 to 12 only, with AM or PM, never 13-23.
export function fmt12(t) {
  if (!t) return '';
  const [hh, mm] = String(t).split(':').map(Number);
  if (isNaN(hh)) return t;
  const period = hh >= 12 ? 'PM' : 'AM';
  const h12 = hh % 12 === 0 ? 12 : hh % 12;
  return `${h12}:${String(mm || 0).padStart(2, '0')} ${period}`;
}

export function Helper({ city, setCity, user, prayer, setPrayer, prayerDate, setPrayerDate, online }) {
  const [loading, setLoading] = useState(false); const [error, setError] = useState('');
  const load = async (c) => {
    setLoading(true); setError('');
    try {
      const today = new Date(); const dd = String(today.getDate()).padStart(2, '0') + '-' + String(today.getMonth() + 1).padStart(2, '0') + '-' + today.getFullYear();
      // Aladhan free API, no key. Method 1 = University of Islamic Sciences, Karachi.
      const res = await fetch(`https://api.aladhan.com/v1/timingsByCity/${dd}?city=${encodeURIComponent(c)}&country=Pakistan&method=1&school=1`);
      const data = await res.json();
      if (data.code !== 200) throw new Error('Prayer times could not be loaded.');
      const timings = {}; PRAYER_NAMES.forEach(n => { timings[n] = String(data.data.timings[n]).slice(0, 5); });
      setPrayer({ timings, date: data.data.date.readable, hijri: data.data.date.hijri.date });
      setPrayerDate(data.data.date.readable);
      localStorage.setItem('noah-prayer', JSON.stringify({ timings, date: data.data.date.readable, hijri: data.data.date.hijri.date, city: c }));
    } catch { setError('Prayer times could not be loaded. Check internet and try again. Saved times, if any, are shown below.'); }
    finally { setLoading(false); }
  };
  useEffect(() => {
    const saved = localStorage.getItem('noah-prayer');
    if (saved) {
      try {
        const p = JSON.parse(saved);
        // Never show another city's saved times under this city.
        if (p.city === city) setPrayer(p); else setPrayer(null);
      } catch {}
    }
    if (online) load(city);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [city, online]);
  const changeCity = async (c) => { setCity(c); try { await setDoc(doc(db, `users/${user.uid}/profile`), { city: c }, { merge: true }); } catch {} };
  return <div>
    <h2>Daily Helper</h2><p className="muted">Prayer times from the free Aladhan API, and verified Pakistan emergency numbers, available offline.</p>
    <div className="card">
      <label>City<select value={city} onChange={e => changeCity(e.target.value)}>{CITIES.map(c => <option key={c}>{c}</option>)}</select></label>
      <button className="btn" onClick={() => load(city)} disabled={loading || !online}>{loading ? 'Loading…' : 'Refresh prayer times'}</button>
      {error && <p className="error">{error}</p>}
      {prayer ? <><p className="muted small">{prayer.date}{prayer.hijri ? ` — Hijri ${prayer.hijri}` : ''} · Calculated times may differ from your local mosque timetable by a few minutes.</p>
        <div className="prayergrid">{PRAYER_NAMES.map(n => { const nowPKT = new Date(new Date().toLocaleString('en-US', { timeZone: 'Asia/Karachi' })); const [hh, mm] = (prayer.timings[n] || '00:00').split(':').map(Number); const upcoming = PRAYER_NAMES.filter(x => { const [h2, m2] = (prayer.timings[x] || '00:00').split(':').map(Number); const t2 = new Date(nowPKT); t2.setHours(h2, m2, 0, 0); return t2 > nowPKT; }); const isNext = upcoming[0] === n; return <div className="prayer" key={n} style={isNext ? { borderColor: 'rgba(0,175,255,.7)', background: 'rgba(0,175,255,.14)' } : undefined}><span>{n}{isNext ? ' — next' : ''}</span><strong>{fmt12(prayer.timings[n])}</strong></div>; })}</div></>
      : <p className="muted">No prayer times loaded yet.</p>}
    </div>
    <div className="card"><h3>Pakistan Emergency Numbers</h3>
      {EMERGENCY_NUMBERS.map(e => <div className="rowline" key={e.number}><span><strong>{e.service}</strong><br /><span className="muted small">{e.detail}</span></span><a className="btn" href={'tel:' + e.number}><Icon d={ICONS.phone} size={16} /> {e.number}</a></div>)}
      <p className="muted small">Sources: Rescue 1122 Punjab (rescue.gov.pk), Islamabad Police public-service notice, Edhi Foundation. Coverage varies by province.</p>
    </div>
    <div className="card"><h3>Offline help</h3>{OFFLINE_FAQ.map(f => <p key={f.q}><strong>{f.q}</strong><br /><span className="muted">{f.a}</span></p>)}</div>
  </div>;
}

export function Settings({ user, city, firstName, setFirstName, theme, setTheme }) {
  const [autoSpeak, setAutoSpeakState] = useState(getAutoSpeak());
  return <div>
    <h2>Settings and Profile</h2>
    <div className="card"><h3>Account</h3>
      <div className="rowline"><span><strong>Signed in as</strong><br /><span className="muted">{user.email}</span></span></div>
      <label>First name — shown on the dashboard greeting
        <input value={firstName} onChange={async e => { const v = e.target.value; setFirstName(v); try { await setDoc(doc(db, `users/${user.uid}/profile`), { firstName: v }, { merge: true }); } catch {} }} placeholder="Your first name" />
      </label>
      <div className="rowline"><span><strong>Selected city</strong><br /><span className="muted">{city}, Pakistan</span></span></div>
      <div className="rowline"><span><strong>Project</strong><br /><span className="muted">Noah — Natural Online Assistant Hub</span></span></div>
      <p className="muted small">Your chats, notes, reminders and memory are stored in Cloud Firestore under your own account, protected by Firebase Authentication and Firestore security rules. The backend calls Gemini with its own server-side key; your browser never sees that key.</p></div>
    <div className="card"><h3>Appearance</h3>
      <p className="muted">Choose how Noah looks on this device.</p>
      <div className="tabs">
        <button className={theme === 'dark' ? 'active' : ''} onClick={() => setTheme('dark')}>Dark</button>
        <button className={theme === 'light' ? 'active' : ''} onClick={() => setTheme('light')}>Light</button>
        <button className={theme === 'system' ? 'active' : ''} onClick={() => setTheme('system')}>System</button>
      </div>
      <p className="muted small">Dark is the default Noah theme. Light is a clean white theme with navy text. System follows your phone or laptop. Your choice is saved on this device and applies to every page at once.</p>
    </div>
    <VoicePicker />
    <div className="card"><h3>Voice replies</h3>
      <label className="checkline"><input type="checkbox" checked={autoSpeak} onChange={e => { setAutoSpeakState(e.target.checked); setAutoSpeak(e.target.checked); }} /><span>Speak replies automatically after voice questions</span></label>
      <p className="muted small">Noah speaks in English (en-US), fluent speed, sentence by sentence so you can stop it at any time.</p>
    </div>
    <div className="card"><h3>Sign out</h3>
      <p className="muted">Sign out of Noah on this device. Your notes, reminders and memory stay saved in your account, and you can sign back in any time.</p>
      <button className="btn danger" style={{width:'100%'}} onClick={() => signOut(auth)}>Sign out</button>
    </div>
  </div>;
}

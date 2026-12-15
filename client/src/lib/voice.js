// FR-03 voice — free, device voices only (no paid TTS, no card).
// What changed in this version:
//  - Real voice choice: category Male / Female / All, plus every English
//    voice the device actually offers, listed by its real name.
//  - Preview any voice before choosing it, speed + pitch controls.
//  - Chunked speaking: replies are spoken sentence by sentence, so Stop
//    works instantly, and tapping the mic or sending a new message
//    interrupts (barge-in) instead of waiting for a long reply to finish.
//  - Faster feel: default rate 1.1 (fluent, not slow), pitch 1.0.
//    Male voices default to pitch 0.9, female to 1.05 — changeable in Settings.
const MALE_NAMES = ['male', 'masculine', 'david', 'james', 'daniel', 'mark', 'guy', 'aaron', 'alex', 'fred', 'jorge', 'thomas', 'george', 'brian', 'christopher', 'john', 'michael', 'richard', 'robert', 'paul', 'andrew', 'josh', 'ryan', 'kevin', 'jason', 'matthew', 'adam', 'jacob', 'nathan', 'samuel', 'oliver', 'henry', 'leo', 'liam', 'noah', 'ethan', 'mason', 'logan', 'lucas', 'jack', 'owen', 'luke', 'gabriel', 'anthony', 'dylan', 'isaac', 'caleb'];
const FEMALE_NAMES = ['female', 'feminine', 'samantha', 'susan', 'karen', 'moira', 'tessa', 'veena', 'fiona', 'zira', 'aria', 'jenny', 'michelle', 'emma', 'sophia', 'olivia', 'ava', 'mia', 'ella', 'grace', 'lily', 'chloe', 'zoe', 'nora', 'hazel', 'victoria', 'amelia', 'isabella', 'google uk english female', 'google us english female'];

function lsGet(k, d) { try { return localStorage.getItem(k) || d; } catch { return d; } }
function lsSet(k, v) { try { localStorage.setItem(k, v); } catch {} }

export function getVoicePref() { return lsGet('noah-voice-pref', 'male'); }
export function setVoicePref(pref) { lsSet('noah-voice-pref', pref); }
// Back-compat: old pref was 'male' | 'auto'. 'auto' now means 'all'.
export function getVoiceCategory() { const p = getVoicePref(); return p === 'auto' ? 'all' : p; }
export function getVoiceId() { return lsGet('noah-voice-id', ''); }
export function setVoiceId(id) { lsSet('noah-voice-id', id || ''); }
export function getVoiceRate() { const v = parseFloat(lsGet('noah-voice-rate', '1.1')); return Number.isFinite(v) && v >= 0.7 && v <= 1.4 ? v : 1.1; }
export function setVoiceRate(r) { lsSet('noah-voice-rate', String(r)); }
export function getVoicePitch() { const v = lsGet('noah-voice-pitch', ''); if (v === '') return null; const n = parseFloat(v); return Number.isFinite(n) ? n : null; }
export function setVoicePitch(p) { lsSet('noah-voice-pitch', p === null || p === undefined ? '' : String(p)); }
export function getAutoSpeak() { try { return localStorage.getItem('noah-autospeak') !== '0'; } catch { return true; } }
export function setAutoSpeak(on) { lsSet('noah-autospeak', on ? '1' : '0'); }
export function ttsSupported() { return typeof window !== 'undefined' && 'speechSynthesis' in window; }

export function getAllVoices() {
  if (!ttsSupported()) return [];
  const voices = window.speechSynthesis.getVoices() || [];
  return voices.filter(v => /^en/i.test(v.lang || '') || /english/i.test(v.name || ''));
}
export function voiceGender(v) {
  const n = (v.name || '').toLowerCase();
  if (FEMALE_NAMES.some(x => n.includes(x))) return 'female';
  if (MALE_NAMES.some(x => n.includes(x))) return 'male';
  return 'unknown';
}
export function listVoices(category = 'all') {
  const all = getAllVoices();
  if (category === 'male') return all.filter(v => voiceGender(v) === 'male');
  if (category === 'female') return all.filter(v => voiceGender(v) === 'female');
  return all;
}
export function pickVoice() {
  if (!ttsSupported()) return null;
  const all = getAllVoices();
  if (!all.length) return null;
  const id = getVoiceId();
  if (id) { const byId = all.find(v => (v.voiceURI || v.name) === id); if (byId) return byId; }
  const cat = getVoiceCategory();
  const pool = listVoices(cat);
  if (pool.length) {
    // Prefer the best-known fluent voices first: Google US English, then
    // Microsoft natural voices, then any en-US voice in the category.
    return pool.find(v => /google us english/i.test(v.name || '')) ||
      pool.find(v => /microsoft.*(guy|aria|jenny|david|zira)/i.test(v.name || '')) ||
      pool.find(v => /^en-US/i.test(v.lang || '')) || pool[0];
  }
  return all.find(v => /google us english/i.test(v.name || '')) || all.find(v => /^en-US/i.test(v.lang || '')) || all[0];
}
export function describeVoice() {
  const v = pickVoice();
  if (!v) return 'No voice available on this device.';
  const g = voiceGender(v);
  return `${v.name} (${v.lang})` + (g !== 'unknown' ? ` — ${g}` : '');
}
export function defaultPitchFor(v) {
  if (!v) return 1.0;
  const g = voiceGender(v);
  if (g === 'male') return 0.9;
  if (g === 'female') return 1.05;
  return 1.0;
}

// Chunked, interruptible speaking. Each sentence is its own utterance,
// so Stop cancels the queue immediately instead of waiting for a long
// reply to finish. A token invalidates an old queue when a new speak()
// or stopSpeaking() starts.
let speakToken = 0;
let speakingNow = false;
export function isSpeaking() { return speakingNow; }
export function stopSpeaking() {
  speakToken++;
  speakingNow = false;
  if (ttsSupported()) { try { window.speechSynthesis.cancel(); } catch {} }
}
function chunkText(text) {
  const clean = String(text || '').replace(/\s+/g, ' ').trim();
  if (!clean) return [];
  const parts = clean.match(/[^.!?]+[.!?]+["')]?|\S+[^.!?]*$/g) || [clean];
  // Keep chunks short enough to stop quickly, but not one word at a time.
  const out = [];
  for (const p of parts) { const s = p.trim(); if (s) out.push(s.length > 220 ? s.slice(0, 220) : s); }
  return out;
}
export function speakEnglish(text, { onstart, onend, onerror } = {}) {
  if (!ttsSupported()) return false;
  const chunks = chunkText(text);
  if (!chunks.length) return false;
  const token = ++speakToken;
  const voice = pickVoice();
  const rate = getVoiceRate();
  const pitch = getVoicePitch() ?? defaultPitchFor(voice);
  let i = 0;
  speakingNow = true;
  if (onstart) onstart();
  const next = () => {
    if (token !== speakToken) return; // interrupted
    if (i >= chunks.length) { speakingNow = false; if (onend) onend(); return; }
    const u = new SpeechSynthesisUtterance(chunks[i++]);
    u.lang = 'en-US'; u.pitch = pitch; u.rate = rate;
    if (voice) u.voice = voice;
    u.onend = () => next();
    u.onerror = () => { if (token === speakToken) { speakingNow = false; if (onerror) onerror(); } };
    try { window.speechSynthesis.speak(u); } catch { speakingNow = false; if (onerror) onerror(); }
  };
  try { window.speechSynthesis.cancel(); } catch {}
  next();
  return true;
}
export function previewVoice(voiceId) {
  if (voiceId) setVoiceId(voiceId);
  return speakEnglish('Hello, I am Noah, your personal assistant. How can I help you today?');
}

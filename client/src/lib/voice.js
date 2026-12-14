// FR-03 voice output: Noah speaks in a masculine English voice.
// Preference is stored on the device: 'male' (default) or 'auto'.
// Male selection looks for male/masculine markers or known male voice names;
// if no male voice is offered, it falls back to the default English voice.
const MALE_NAMES = ['male', 'masculine', 'david', 'james', 'daniel', 'mark', 'guy', 'aaron', 'alex', 'fred', 'jorge', 'thomas', 'george', 'brian', 'christopher', 'john', 'michael', 'richard', 'robert', 'paul', 'andrew', 'josh', 'ryan', 'kevin', 'jason', 'matthew', 'adam', 'jacob', 'nathan', 'samuel', 'oliver', 'henry', 'leo', 'liam', 'noah', 'ethan', 'mason', 'logan', 'lucas', 'jack', 'owen', 'luke', 'gabriel', 'anthony', 'dylan', 'isaac', 'caleb', 'google us english'];

export function getVoicePref() {
  try { return localStorage.getItem('noah-voice-pref') || 'male'; } catch { return 'male'; }
}
export function setVoicePref(pref) {
  try { localStorage.setItem('noah-voice-pref', pref); } catch {}
}
export function getAutoSpeak() {
  try { return localStorage.getItem('noah-autospeak') !== '0'; } catch { return true; }
}
export function setAutoSpeak(on) {
  try { localStorage.setItem('noah-autospeak', on ? '1' : '0'); } catch {}
}
export function ttsSupported() {
  return typeof window !== 'undefined' && 'speechSynthesis' in window;
}
export function pickVoice(pref = getVoicePref()) {
  if (!ttsSupported()) return null;
  const voices = window.speechSynthesis.getVoices() || [];
  if (!voices.length) return null;
  const english = voices.filter(v => /^en([-_](US|GB))?/i.test(v.lang || ''));
  const pool = english.length ? english : voices;
  if (pref === 'male') {
    const male = pool.find(v => MALE_NAMES.some(n => (v.name || '').toLowerCase().includes(n)));
    if (male) return male;
  }
  return pool.find(v => /^en-US/i.test(v.lang || '')) || pool[0];
}
export function describeVoice(pref = getVoicePref()) {
  const v = pickVoice(pref);
  if (!v) return 'No voice available on this device.';
  const male = MALE_NAMES.some(n => (v.name || '').toLowerCase().includes(n));
  return `${v.name} (${v.lang})` + (pref === 'male' && !male ? ' — no male voice is offered on this device, so the default English voice is used.' : '');
}
// Speak text in English with Noah's masculine voice settings:
// slightly lower pitch (0.85), normal rate (1.0).
export function speakEnglish(text, { onstart, onend, onerror } = {}) {
  if (!ttsSupported()) return false;
  window.speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = 'en-US'; u.pitch = 0.85; u.rate = 1.0;
  const voice = pickVoice();
  if (voice) u.voice = voice;
  if (onstart) u.onstart = onstart;
  if (onend) u.onend = onend;
  if (onerror) u.onerror = onerror;
  window.speechSynthesis.speak(u);
  return true;
}
export function stopSpeaking() {
  if (ttsSupported()) window.speechSynthesis.cancel();
}

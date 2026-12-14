// FR-09 Offline Mode: rule-based fixed English commands. No LLM, no model download.
import { EMERGENCY_NUMBERS, OFFLINE_FAQ } from './emergency.js';

export function parseOfflineCommand(raw, ctx) {
  const text = String(raw || '').trim();
  const lower = text.toLowerCase();
  const help = 'Offline commands that work: show notes, search notes <word>, add note <text>, show reminders, add reminder <text>, show memory, emergency numbers, prayer times, help.';
  if (!lower) return { type: 'text', text: 'Type a command. ' + help };
  if (/^(help|what can you do)/.test(lower)) return { type: 'faq', text: help };
  if (lower.includes('emergency')) return { type: 'emergency', text: 'Pakistan emergency numbers:', items: EMERGENCY_NUMBERS };
  if (lower.includes('prayer')) return { type: 'prayer', text: ctx.prayerText || 'Prayer times need a saved city and a recent online fetch. Open Daily Helper when online to load them.' };
  if (lower.startsWith('add note')) {
    const body = text.slice(8).trim();
    if (!body) return { type: 'text', text: 'Please write the note after "add note".' };
    return { type: 'addNote', note: body, text: 'Note saved offline. It will sync when internet returns.' };
  }
  if (lower === 'show notes' || lower === 'show my notes' || lower === 'my notes') {
    if (!ctx.notes?.length) return { type: 'text', text: 'You have no notes saved yet.' };
    return { type: 'list', text: 'Your notes:', items: ctx.notes.map(n => n.title || n.body) };
  }
  if (lower.startsWith('search notes') || lower.startsWith('find note') || lower.startsWith('find notes') || lower.startsWith('search note')) {
    const q = text.replace(/^search notes?/i, '').replace(/^find notes?/i, '').trim().toLowerCase();
    if (!q) return { type: 'text', text: 'Please write a word after "search notes".' };
    const hits = (ctx.notes || []).filter(n => ((n.title || '') + ' ' + (n.body || '')).toLowerCase().includes(q));
    if (!hits.length) return { type: 'text', text: `No saved note contains "${q}".` };
    return { type: 'list', text: `Notes matching "${q}":`, items: hits.map(n => n.title || n.body) };
  }
  if (lower.startsWith('remind me to') || lower.startsWith('add reminder') || lower.startsWith('add task')) {
    const body = text.replace(/^remind me to/i, '').replace(/^add reminder/i, '').replace(/^add task/i, '').trim();
    if (!body) return { type: 'text', text: 'Please write the task after "remind me to".' };
    return { type: 'addReminder', reminder: body, text: 'Reminder saved offline. It will sync when internet returns. Set its date and time in Reminders when online.' };
  }
  if (lower === 'show reminders' || lower === 'show my reminders' || lower === 'my reminders' || lower === 'show tasks' || lower === 'show my tasks' || lower === 'my tasks') {
    if (!ctx.reminders?.length) return { type: 'text', text: 'You have no reminders saved yet.' };
    return { type: 'list', text: 'Your reminders:', items: ctx.reminders.map(r => r.title + (r.completed ? ' (done)' : '')) };
  }
  if (lower === 'show memory' || lower === 'show my memory' || lower === 'my memory') {
    if (!ctx.memory?.length) return { type: 'text', text: 'Noah has no memory saved for you yet. Add facts in the Memory screen.' };
    return { type: 'list', text: 'What Noah remembers:', items: ctx.memory.map(m => m.text) };
  }
  const faq = OFFLINE_FAQ.find(f => lower.includes(f.q.toLowerCase().replace('?', '')) || f.q.toLowerCase().split(' ').slice(2, 5).some(w => w.length > 4 && lower.includes(w)));
  if (faq) return { type: 'text', text: faq.a };
  return { type: 'text', text: 'Full AI chat needs internet. Offline I can only run fixed commands. ' + help };
}

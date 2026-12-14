// SRS FR-02/FR-04: the backend receives only memory relevant to this message.
// Relevance = shared meaningful word (4+ letters); if nothing matches, no memory
// is sent, so Gemini never gets unrelated personal facts.
export function relevantMemory(message, memory) {
  const words = String(message || '').toLowerCase().split(/[^a-z]+/).filter(w => w.length >= 4);
  if (!words.length) return [];
  return memory.filter(m => { const t = String(m.text || '').toLowerCase(); return words.some(w => t.includes(w)); });
}

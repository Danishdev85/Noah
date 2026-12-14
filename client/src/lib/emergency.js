// Pakistan emergency numbers, verified 2026-12-14 from public sources:
// Police 15, Rescue 1122, Edhi 115, Fire Brigade 16, Motorway Police 130
// (Rescue 1122 Punjab / rescue.gov.pk, Islamabad Police public-service notice,
//  Edhi Foundation). Coverage varies by province; always confirm locally.
export const EMERGENCY_NUMBERS = [
  { number: '15', service: 'Police Emergency', detail: 'Crime in progress, threats, accidents needing police.' },
  { number: '1122', service: 'Rescue 1122', detail: 'Ambulance, fire and rescue. Provincial service.' },
  { number: '115', service: 'Edhi Ambulance', detail: 'Edhi Foundation ambulance and emergency transport.' },
  { number: '16', service: 'Fire Brigade', detail: 'Fires. In many areas 1122 also responds to fires.' },
  { number: '130', service: 'Motorway Police', detail: 'Breakdowns and accidents on motorways and national highways.' },
];
export const OFFLINE_FAQ = [
  { q: 'What can Noah do offline?', a: 'Offline Noah can show notes, reminders, memory, prayer times and emergency numbers, and save new notes and reminders. Full AI chat needs internet.' },
  { q: 'How do I add a note offline?', a: 'Type or say: add note <your note>. It is saved on this device and syncs when internet returns.' },
  { q: 'How do I add a reminder offline?', a: 'Type or say: remind me to <task>. Add a date and time in the Reminders screen when you are back online.' },
  { q: 'Why does AI chat not work offline?', a: 'AI chat uses the Gemini API through the backend, which needs internet. Offline mode uses fixed rules only, with no model download.' },
  { q: 'What is Noah?', a: 'Noah is a personal assistant hub. It syncs your chats, notes, reminders and memory across your devices when you are signed in.' },
];

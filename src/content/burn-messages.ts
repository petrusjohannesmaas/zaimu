// The consoling messages the burn overlay picks from. They live in one list
// so the owner can change them without touching the screen.
export const burnMessages = [
  'This is what savings are for. You planned ahead, and today it paid off.',
  "Life happens. You had something set aside, and that is a win.",
  "Using savings for a real need isn't failing. It's the plan working.",
  'The pot will grow again, one rand at a time.',
  'Hard week? You still wrote it down. That counts.',
];

export function pickBurnMessage(random: () => number = Math.random): string {
  return burnMessages[Math.floor(random() * burnMessages.length)] ?? burnMessages[0];
}

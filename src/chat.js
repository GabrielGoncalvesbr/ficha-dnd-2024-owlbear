export const CHAT_PREFIX = 'br.ficha-dnd2024/chat/';
export const ROLLS_PER_PLAYER = 100;

export function rollColor(natural) {
  return natural === 1 ? 'failure' : natural === 20 ? 'critical' : '';
}

export function chatEntries(metadata, local = []) {
  const entries = [...local];
  for (const [key, value] of Object.entries(metadata || {})) {
    if (key.startsWith(CHAT_PREFIX) && Array.isArray(value)) entries.push(...value);
  }
  const unique = new Map();
  for (const entry of entries) {
    if (entry && typeof entry.id === 'string' && typeof entry.label === 'string' &&
        typeof entry.name === 'string' && Number.isFinite(entry.total) && Number.isFinite(entry.time)) {
      unique.set(entry.id, entry);
    }
  }
  return [...unique.values()].sort((a,b) => a.time - b.time || a.id.localeCompare(b.id)).slice(-200);
}

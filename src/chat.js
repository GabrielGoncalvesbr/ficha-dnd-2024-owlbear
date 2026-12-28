export const CHAT_PREFIX = 'br.ficha-dnd2024/chat/';
export const ROLLS_PER_PLAYER = 100;

export function rollColor(natural) {
  return natural === 1 ? 'failure' : natural === 20 ? 'critical' : '';
}

export function chatIdentity(name) {
  const words = String(name || 'Personagem').trim().split(/\s+/).filter(Boolean);
  const initials = (words[0]?.[0] || 'P') + (words.length > 1 ? words.at(-1)[0] : '');
  let hash = 0;
  for (const ch of words.join(' ')) hash = (hash * 31 + ch.codePointAt(0)) >>> 0;
  return { initials: initials.toLocaleUpperCase('pt-BR'), color: hash % 6 };
}

export function chatDay(time, now = new Date()) {
  const date = new Date(time);
  if (Number.isNaN(date.getTime())) return 'Data desconhecida';
  const day = d => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  if (day(date) === day(now)) return 'Hoje';
  const yesterday = new Date(now);
  yesterday.setDate(yesterday.getDate() - 1);
  if (day(date) === day(yesterday)) return 'Ontem';
  return date.toLocaleDateString('pt-BR', { day: '2-digit', month: 'short', year: 'numeric' });
}

export function chatEntries(metadata, local = []) {
  const entries = [...local];
  for (const [key, value] of Object.entries(metadata || {})) {
    if (key.startsWith(CHAT_PREFIX) && Array.isArray(value)) entries.push(...value);
  }
  const unique = new Map();
  for (const entry of entries) {
    if (entry && typeof entry.id === 'string' && typeof entry.label === 'string' &&
        typeof entry.name === 'string' && Number.isFinite(entry.total) &&
        Number.isFinite(entry.time) && !Number.isNaN(new Date(entry.time).getTime())) {
      unique.set(entry.id, entry);
    }
  }
  return [...unique.values()].sort((a,b) => a.time - b.time || a.id.localeCompare(b.id)).slice(-200);
}

import { normalizeSheet } from './rules.js';

export const TOKEN_SHEET_KEY = 'br.ficha-dnd2024/character-sheet';

export function isCharacterToken(item) {
  return item?.type === 'IMAGE' && item.layer === 'CHARACTER';
}

export function tokenSheet(item) {
  const value = item?.metadata?.[TOKEN_SHEET_KEY];
  if (!value || typeof value.revision !== 'string' || !value.sheet || typeof value.sheet !== 'object') return null;
  try { return { revision: value.revision, sheet: normalizeSheet(value.sheet) }; }
  catch { return null; }
}

export function makeTokenSheet(sheet, revision) {
  return { revision, sheet: normalizeSheet(sheet) };
}

export function tokenImageUrl(item) {
  const value = item?.type === 'IMAGE' ? item.image?.url : null;
  if (typeof value !== 'string') return '';
  try {
    const url = new URL(value);
    return ['https:', 'http:'].includes(url.protocol) ? url.href : '';
  } catch { return ''; }
}

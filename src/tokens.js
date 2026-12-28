import { normalizeSheet } from './rules.js';

export const TOKEN_SHEET_KEY = 'br.ficha-dnd2024/character-sheet';
export const TOKEN_DISPLAY_KEY = 'br.ficha-dnd2024/vitals-display';

export function tokenDisplay(item) {
  const mode = item?.metadata?.[TOKEN_DISPLAY_KEY];
  return ['numbers','bar','off'].includes(mode) ? mode : 'numbers';
}

export function vitals(sheet) {
  return { hp: sheet.hp, maxHp: sheet.maxHp, tempHp: sheet.tempHp, ac: sheet.ac };
}

export function vitalRatio(sheet) {
  return Math.max(0, Math.min(1, sheet.hp / Math.max(1, sheet.maxHp)));
}

export function vitalColor(ratio) {
  return ratio > .5 ? '#42b96c' : ratio > .25 ? '#e6ad39' : '#df4c48';
}

export function isCharacterToken(item) {
  return item?.type === 'IMAGE' && item.layer === 'CHARACTER';
}

export function tokenSheet(item) {
  const value = item?.metadata?.[TOKEN_SHEET_KEY];
  if (!value || typeof value.revision !== 'string' || !value.sheet || typeof value.sheet !== 'object') return null;
  try {
    const sheet = normalizeSheet(value.sheet);
    if ((!sheet.name || sheet.name === 'Novo personagem') && typeof item.name === 'string' && item.name.trim()) {
      sheet.name = item.name.trim().slice(0,150);
    }
    return { revision: value.revision, sheet };
  }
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

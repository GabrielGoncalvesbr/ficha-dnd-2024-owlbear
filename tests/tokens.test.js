import assert from 'node:assert/strict';
import { test } from 'node:test';
import { newSheet } from '../src/rules.js';
import { TOKEN_SHEET_KEY, isCharacterToken, tokenSheet, makeTokenSheet } from '../src/tokens.js';

test('vincula e recupera fichas de tokens de personagem', () => {
  const sheet = newSheet();
  sheet.name = 'Aria';
  const token = { type: 'IMAGE', layer: 'CHARACTER', metadata: {} };
  assert.equal(isCharacterToken(token), true);
  assert.equal(isCharacterToken({ type: 'IMAGE', layer: 'MAP' }), false);
  assert.equal(tokenSheet(token), null);
  token.metadata[TOKEN_SHEET_KEY] = makeTokenSheet(sheet, 'rev-1');
  assert.equal(tokenSheet(token).sheet.name, 'Aria');
  assert.equal(tokenSheet(token).revision, 'rev-1');
  token.metadata[TOKEN_SHEET_KEY] = { sheet };
  assert.equal(tokenSheet(token), null);
});

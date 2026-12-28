import assert from 'node:assert/strict';
import { test } from 'node:test';
import { newSheet } from '../src/rules.js';
import { TOKEN_SHEET_KEY, TOKEN_DISPLAY_KEY, isCharacterToken, tokenSheet, makeTokenSheet, tokenImageUrl, tokenDisplay, vitals, vitalRatio, vitalColor } from '../src/tokens.js';

test('indicadores usam PV, CA e modo de exibição', () => {
  const sheet = {hp: 25, maxHp: 50, tempHp: 3, ac: 16};
  assert.deepEqual(vitals(sheet), sheet);
  assert.equal(vitalRatio(sheet), .5);
  assert.equal(vitalRatio({hp: 5, maxHp: 0}), 1);
  assert.equal(vitalRatio({hp: -5, maxHp: 10}), 0);
  assert.notEqual(vitalColor(.9), vitalColor(.1));
  assert.equal(tokenDisplay({metadata:{[TOKEN_DISPLAY_KEY]:'bar'}}), 'bar');
  assert.equal(tokenDisplay({metadata:{}}), 'numbers');
});

test('retratos usam a imagem do token quando disponível', () => {
  assert.equal(tokenImageUrl({ type: 'IMAGE', image: { url: 'https://example.com/token.png' } }), 'https://example.com/token.png');
  assert.equal(tokenImageUrl({ type: 'IMAGE', image: { url: 'invalid' } }), '');
  assert.equal(tokenImageUrl(null), '');
});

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

test('usa o nome do token para fichas antigas sem nome personalizado', () => {
  const token = {name:'Poltergeist',metadata:{[TOKEN_SHEET_KEY]:makeTokenSheet({...newSheet(),name:'Novo personagem'},'r1')}};
  assert.equal(tokenSheet(token).sheet.name,'Poltergeist');
  token.metadata[TOKEN_SHEET_KEY].sheet.name = 'Fantasma';
  assert.equal(tokenSheet(token).sheet.name,'Fantasma');
});

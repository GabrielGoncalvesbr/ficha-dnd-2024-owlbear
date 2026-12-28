import test from 'node:test';
import assert from 'node:assert/strict';
import { CHAT_PREFIX, chatEntries, rollColor, chatIdentity, chatDay } from '../src/chat.js';

test('identidade e datas do chat', () => {
  assert.deepEqual(chatIdentity('Aria da Lua'), chatIdentity('Aria da Lua'));
  assert.equal(chatIdentity('Aria da Lua').initials, 'AL');
  assert.equal(chatIdentity('').initials, 'P');
  const now = new Date(2026, 11, 28, 12);
  assert.equal(chatDay(new Date(2026, 11, 28, 8), now), 'Hoje');
  assert.equal(chatDay(new Date(2026, 11, 27, 23), now), 'Ontem');
  assert.equal(chatDay(NaN, now), 'Data desconhecida');
});

test('cores usam o resultado natural do d20', () => {
  assert.equal(rollColor(1),'failure');
  assert.equal(rollColor(20),'critical');
  assert.equal(rollColor(19),'');
  assert.equal(rollColor(null),'');
});
test('histórico combina jogadores, ordena e remove duplicatas', () => {
  const a = {id:'a',name:'Aria',label:'Percepção',total:12,time:1};
  const b = {id:'b',name:'Tor',label:'Iniciativa',total:20,time:2};
  const entries = chatEntries({[CHAT_PREFIX+'1']:[b,a],unrelated:[{}]},[a]);
  assert.deepEqual(entries,[a,b]);
});

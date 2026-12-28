import test from 'node:test';
import assert from 'node:assert/strict';
import { CHAT_PREFIX, chatEntries, rollColor } from '../src/chat.js';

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

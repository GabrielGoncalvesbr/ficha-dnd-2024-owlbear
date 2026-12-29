import test from 'node:test';
import assert from 'node:assert/strict';
import { newSheet, normalizeSheet } from '../src/rules.js';
import { typedDamage, concentrationDC, initiativeOrder, advanceTurn } from '../src/encounter.js';
import { applyTypedDamage, applyDamageDetailed } from '../src/combat.js';

test('defesas reduzem, ampliam e anulam dano por tipo', () => {
  const s = {...newSheet(),resistances:['fire'],vulnerabilities:['cold'],immunities:['poison']};
  assert.equal(typedDamage(9,'fire',s),4);
  assert.equal(typedDamage(9,'cold',s),18);
  assert.equal(typedDamage(9,'poison',s),0);
  assert.equal(typedDamage(9,'',s),9);
  assert.equal(applyTypedDamage(s,9,'fire').sheet.hp,6);
});
test('concentração usa a CD do dano e termina em falha ou com 0 PV', () => {
  const s = {...newSheet(),maxHp:100,hp:100,concentration:'Magia'};
  assert.equal(concentrationDC(25),12);
  assert.equal(applyDamageDetailed(s,20,() => .99).sheet.concentration,'Magia');
  assert.equal(applyDamageDetailed(s,20,() => 0).sheet.concentration,'');
  assert.equal(applyDamageDetailed(s,100,() => .99).concentration.ended,true);
  assert.equal(applyTypedDamage({...s,immunities:['fire']},20,'fire').concentration,null);
});
test('iniciativa desempata por destreza e avança a rodada', () => {
  const order = initiativeOrder([{id:'a',name:'A',initiative:12,dex:10},{id:'b',name:'B',initiative:12,dex:16}]);
  assert.equal(order[0].id,'b');
  assert.deepEqual(advanceTurn({order,index:1,round:2}),{order,index:0,round:3});
});
test('fichas antigas recebem campos e preservam condições e magias', () => {
  const s = normalizeSheet({conditions:['prone','prone','invalid'],resistances:['fire'],
    spells:[{name:'Magia',level:1,concentration:true,action:'bonus'}]});
  assert.deepEqual(s.conditions,['prone']);
  assert.deepEqual(s.resistances,['fire']);
  assert.equal(s.actions.reaction,false);
  assert.equal(s.spells[0].concentration,true);
  assert.equal(s.spells[0].action,'bonus');
});

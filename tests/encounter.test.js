import test from 'node:test';
import assert from 'node:assert/strict';
import { newSheet, normalizeSheet } from '../src/rules.js';
import { typedDamage } from '../src/encounter.js';
import { applyTypedDamage } from '../src/combat.js';

test('defesas reduzem, ampliam e anulam dano por tipo', () => {
  const s = {...newSheet(),resistances:['fire'],vulnerabilities:['cold'],immunities:['poison']};
  assert.equal(typedDamage(9,'fire',s),4);
  assert.equal(typedDamage(9,'cold',s),18);
  assert.equal(typedDamage(9,'poison',s),0);
  assert.equal(typedDamage(9,'',s),9);
  assert.equal(applyTypedDamage(s,9,'fire').sheet.hp,6);
});
test('fichas antigas preservam defesas e detalhes de magias', () => {
  const s = normalizeSheet({conditions:['prone','prone','invalid'],resistances:['fire'],
    spells:[{name:'Magia',level:1,concentration:true,action:'bonus'}]});
  assert.deepEqual(s.resistances,['fire']);
  assert.equal(s.conditions,undefined);
  assert.equal(s.spells[0].concentration,true);
  assert.equal(s.spells[0].action,'bonus');
});

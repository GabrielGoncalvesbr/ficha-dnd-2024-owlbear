import test from 'node:test';
import './chat.test.js';
import './encounter.test.js';
import assert from 'node:assert/strict';
import { mod, proficiency, skillBonus, rollD20, rollFormula, parseDiceFormula, newSheet, normalizeSheet, classSlots, classPresets } from '../src/rules.js';

test('modificadores e proficiência por nível', () => {
  assert.equal(mod(9), -1);
  assert.equal(mod(18), 4);
  assert.deepEqual([1,4,5,9,13,17,20].map(proficiency), [2,2,3,4,5,6,6]);
});
test('perícia com especialização', () => {
  const s = newSheet();
  s.level = 5; s.abilities.wis = 16; s.skills.perception = 2;
  assert.equal(skillBonus(s,'perception'), 9);
});
test('vantagem, desvantagem e fórmulas', () => {
  const sequence = () => { const n = [0.1,0.9]; return () => n.shift(); };
  assert.deepEqual(rollD20(3,'adv',sequence()), {dice:[3,19],die:19,total:22});
  assert.equal(rollD20(-2,'dis',sequence()).total, 1);
  assert.deepEqual(rollFormula('2d6-3', () => 0.5), {dice:[4,4],total:5});
  assert.throws(() => rollFormula('99d20'));
  assert.throws(() => rollFormula('abc'));
});
test('fórmulas aceitam dados de tamanhos diferentes', () => {
  assert.deepEqual(parseDiceFormula('2d6 + 1d8 - 3'), {
    groups:[{count:2,sides:6},{count:1,sides:8}],modifier:-3
  });
  assert.deepEqual(rollFormula('1d6+1d8+3',() => .5), {dice:[4,5],total:12});
  assert.throws(() => parseDiceFormula('30d6+21d8'));
  assert.throws(() => parseDiceFormula('1d6-1d8'));
  assert.throws(() => parseDiceFormula('1d6+0d8'));
  assert.throws(() => parseDiceFormula('1d6+1d7'));
});
test('espaços de conjuração de classe única', () => {
  assert.deepEqual(classSlots('Mago',5), [4,3,2,0,0,0,0,0,0]);
  assert.deepEqual(classSlots('Paladino',1), [2,0,0,0,0,0,0,0,0]);
  assert.deepEqual(classSlots('Patrulheiro',5), [4,2,0,0,0,0,0,0,0]);
  assert.deepEqual(classSlots('Mago',20), [4,3,3,3,3,2,2,1,1]);
  assert.equal(classSlots('Bruxo',5), null);
  assert.equal(Object.keys(classPresets).length, 12);
});
test('importação limita valores e preserva dados válidos', () => {
  const s = normalizeSheet({name:'Aria',level:90,maxHp:12,hp:90,abilities:{str:99},spellSlots:[{max:2,used:9}]});
  assert.equal(s.name,'Aria'); assert.equal(s.level,20);
  assert.equal(s.hp,12); assert.equal(s.abilities.str,30);
  assert.deepEqual(s.spellSlots[0],{max:2,used:2});
  assert.throws(() => normalizeSheet(null));
});

import './tokens.test.js';
import './vital-layout.test.js';
import './combat.test.js';

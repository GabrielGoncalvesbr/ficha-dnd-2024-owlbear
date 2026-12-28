import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveAttack, applyDamage } from '../src/combat.js';

const attack = {damage:'2d6+3',damageBonus:2};
const target = {ac:15,hp:20,tempHp:4};
test('acerto inclui empate com CA e respeita 1 e 20 naturais', () => {
  assert.equal(resolveAttack(attack,{die:12,total:15},target,()=>0).damage, 7);
  assert.equal(resolveAttack(attack,{die:11,total:14},target).hit, false);
  assert.equal(resolveAttack(attack,{die:1,total:30},target).hit, false);
  const crit = resolveAttack(attack,{die:20,total:10},target,()=>0);
  assert.equal(crit.critical, true);
  assert.equal(crit.damage, 9);
  assert.equal(crit.dice.length, 4);
});
test('dano consome PV temporários antes dos PV', () => {
  assert.deepEqual(applyDamage(target,9), {ac:15,hp:15,tempHp:0});
  assert.equal(applyDamage(target,100).hp, 0);
  assert.equal(target.hp, 20);
});

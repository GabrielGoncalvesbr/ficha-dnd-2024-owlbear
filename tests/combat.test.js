import test from 'node:test';
import assert from 'node:assert/strict';
import { attackResult, rollAttackDamage, applyDamage } from '../src/combat.js';

const attack = {damage:'2d6+3',damageBonus:2};
const target = {ac:15,hp:20,tempHp:4};
test('acerto inclui empate com CA e respeita 1 e 20 naturais', () => {
  assert.equal(attackResult({die:12,total:15},target).hit, true);
  assert.equal(attackResult({die:11,total:14},target).hit, false);
  assert.equal(attackResult({die:1,total:30},target).hit, false);
  assert.equal(attackResult({die:20,total:10},target).critical, true);
  assert.equal(rollAttackDamage(attack,false,()=>0).damage, 7);
  const crit = rollAttackDamage(attack,true,()=>0);
  assert.equal(crit.damage, 9);
  assert.equal(crit.dice.length, 4);
});
test('dano consome PV temporários antes dos PV', () => {
  assert.deepEqual(applyDamage(target,9), {ac:15,hp:15,tempHp:0});
  assert.equal(applyDamage(target,100).hp, 0);
  assert.equal(target.hp, 20);
});
test('crítico dobra cada grupo de dados e soma o modificador uma vez', () => {
  const result = rollAttackDamage({damage:'1d6+1d8+3',damageBonus:2},true,() => .5);
  assert.deepEqual(result.dice,[4,5,4,5]);
  assert.equal(result.damage,23);
});

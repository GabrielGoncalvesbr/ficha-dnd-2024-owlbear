import { rollFormula } from './rules.js';
import { typedDamage } from './encounter.js';

export function attackResult(roll, target) {
  const critical = roll.die === 20;
  const hit = roll.die !== 1 && (critical || roll.total >= target.ac);
  return { hit, critical: hit && critical };
}

export function rollAttackDamage(attack, critical = false, random = Math.random) {
  const first = rollFormula(attack.damage, random);
  const extra = critical ? rollFormula(attack.damage, random).dice : [];
  const damage = Math.max(0, first.total + extra.reduce((sum,n) => sum+n,0) + attack.damageBonus);
  return { damage, dice: [...first.dice,...extra] };
}

export function applyDamage(sheet, damage) {
  return applyDamageDetailed(sheet,damage).sheet;
}

export function applyDamageDetailed(sheet, damage, random = Math.random) {
  const absorbed = Math.min(sheet.tempHp, Math.max(0,damage));
  const next = { ...sheet, tempHp: sheet.tempHp - absorbed,
    hp: Math.max(0, sheet.hp - (Math.max(0,damage) - absorbed)) };
  return {sheet:next};

}

export function applyTypedDamage(sheet, damage, type, random = Math.random) {
  const amount = typedDamage(damage,type,sheet);
  return {...applyDamageDetailed(sheet,amount,random),amount};
}

import { rollFormula } from './rules.js';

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
  const absorbed = Math.min(sheet.tempHp, Math.max(0,damage));
  return { ...sheet, tempHp: sheet.tempHp - absorbed,
    hp: Math.max(0, sheet.hp - (Math.max(0,damage) - absorbed)) };
}

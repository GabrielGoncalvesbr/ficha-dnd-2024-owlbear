import { rollFormula, rollD20, mod, proficiency } from './rules.js';
import { concentrationDC, typedDamage } from './encounter.js';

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
  let next = { ...sheet, tempHp: sheet.tempHp - absorbed,
    hp: Math.max(0, sheet.hp - (Math.max(0,damage) - absorbed)) };
  let concentration = null;
  if (sheet.concentration && damage > 0) {
    if (next.hp <= 0 || next.conditions?.some(c => ['incapacitated','paralyzed','petrified','stunned','unconscious'].includes(c))) {
      concentration = {ended:true};
      next = {...next,concentration:''};
    } else {
      const dc = concentrationDC(damage);
      const bonus = mod(sheet.abilities.con) + (sheet.saves?.con ? proficiency(sheet.level) : 0);
      const roll = rollD20(bonus,'normal',random);
      concentration = {dc,roll:roll.total,die:roll.die,success:roll.total >= dc};
      if (!concentration.success) next = {...next,concentration:''};
    }
  }
  return {sheet:next,concentration};
}

export function applyTypedDamage(sheet, damage, type, random = Math.random) {
  const amount = typedDamage(damage,type,sheet);
  return {...applyDamageDetailed(sheet,amount,random),amount};
}

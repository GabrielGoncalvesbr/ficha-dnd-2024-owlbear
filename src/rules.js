import { encounterFields, damageTypes, spellDetails } from './encounter.js';

export const abilities = [
  ['str', 'Força', 'FOR'], ['dex', 'Destreza', 'DES'],
  ['con', 'Constituição', 'CON'], ['int', 'Inteligência', 'INT'],
  ['wis', 'Sabedoria', 'SAB'], ['cha', 'Carisma', 'CAR']
];
export const skills = [
  ['acrobatics','Acrobacia','dex'], ['animal','Adestrar Animais','wis'],
  ['arcana','Arcanismo','int'], ['athletics','Atletismo','str'],
  ['deception','Atuação','cha'], ['stealth','Furtividade','dex'],
  ['history','História','int'], ['insight','Intuição','wis'],
  ['intimidation','Intimidação','cha'], ['investigation','Investigação','int'],
  ['sleight','Prestidigitação','dex'], ['medicine','Medicina','wis'],
  ['nature','Natureza','int'], ['perception','Percepção','wis'],
  ['persuasion','Persuasão','cha'], ['religion','Religião','int'],
  ['survival','Sobrevivência','wis'], ['performance','Performance','cha']
];
// Deception and Performance are separate skills.
skills.find(s => s[0] === 'deception')[1] = 'Enganação';
export const mod = score => Math.floor((Number(score) - 10) / 2);
export const proficiency = level => 2 + Math.floor((Math.min(20, Math.max(1, Number(level))) - 1) / 4);
export const signed = n => n >= 0 ? '+' + n : String(n);
export const clamp = (n, min, max) => Math.min(max, Math.max(min, Number(n) || 0));
export const classPresets = {
  'Bárbaro': { saves: ['str','con'], die: 12 },
  'Bardo': { saves: ['dex','cha'], die: 8, magic: 'cha', caster: 'full' },
  'Bruxo': { saves: ['wis','cha'], die: 8, magic: 'cha' },
  'Clérigo': { saves: ['wis','cha'], die: 8, magic: 'wis', caster: 'full' },
  'Druida': { saves: ['int','wis'], die: 8, magic: 'wis', caster: 'full' },
  'Feiticeiro': { saves: ['con','cha'], die: 6, magic: 'cha', caster: 'full' },
  'Guerreiro': { saves: ['str','con'], die: 10 },
  'Ladino': { saves: ['dex','int'], die: 8 },
  'Mago': { saves: ['int','wis'], die: 6, magic: 'int', caster: 'full' },
  'Monge': { saves: ['str','dex'], die: 8 },
  'Paladino': { saves: ['wis','cha'], die: 10, magic: 'cha', caster: 'half' },
  'Patrulheiro': { saves: ['str','dex'], die: 10, magic: 'wis', caster: 'half' }
};
const slotTable = [
  [2],[3],[4,2],[4,3],[4,3,2],[4,3,3],[4,3,3,1],[4,3,3,2],
  [4,3,3,3,1],[4,3,3,3,2],[4,3,3,3,2,1],[4,3,3,3,2,1],
  [4,3,3,3,2,1,1],[4,3,3,3,2,1,1],[4,3,3,3,2,1,1,1],
  [4,3,3,3,2,1,1,1],[4,3,3,3,2,1,1,1,1],[4,3,3,3,3,1,1,1,1],
  [4,3,3,3,3,2,1,1,1],[4,3,3,3,3,2,2,1,1]
];
export function classSlots(name, level) {
  const caster = classPresets[name]?.caster;
  if (!caster) return null;
  const n = Math.trunc(clamp(level,1,20));
  const row = slotTable[(caster === 'half' ? Math.ceil(n/2) : n)-1];
  return Array.from({length:9}, (_,i) => row[i] || 0);
}
export function skillBonus(sheet, id) {
  const skill = skills.find(s => s[0] === id);
  if (!skill) return 0;
  return mod(sheet.abilities[skill[2]]) + proficiency(sheet.level) * (sheet.skills[id] || 0);
}
export function rollDie(sides, random = Math.random) {
  return 1 + Math.floor(random() * sides);
}
export function rollD20(bonus, mode = 'normal', random = Math.random) {
  const dice = [rollDie(20, random)];
  if (mode !== 'normal') dice.push(rollDie(20, random));
  const die = mode === 'adv' ? Math.max(...dice) : mode === 'dis' ? Math.min(...dice) : dice[0];
  return { dice, die, total: die + bonus };
}
export function parseDiceFormula(formula) {
  const source = String(formula).trim().replace(/\s+/g,'').toLowerCase();
  const invalid = () => { throw new Error('Use uma fórmula como 1d6+1d8+3 (até 50 dados).'); };
  if (!source || source.length > 150) return invalid();
  const first = /^(\d{1,2})d(100|20|12|10|8|6|4)/.exec(source);
  if (!first) return invalid();
  const groups = [{count:+first[1],sides:+first[2]}];
  let position = first[0].length, modifier = 0;
  const term = /([+-])(?:(\d{1,2})d(100|20|12|10|8|6|4)|(\d{1,3}))/y;
  while (position < source.length) {
    term.lastIndex = position;
    const match = term.exec(source);
    if (!match) return invalid();
    if (match[2]) {
      if (match[1] !== '+') return invalid();
      groups.push({count:+match[2],sides:+match[3]});
    } else modifier += (match[1] === '-' ? -1 : 1) * +match[4];
    position = term.lastIndex;
  }
  const count = groups.reduce((sum,g) => sum + g.count,0);
  if (groups.some(g => g.count < 1) || count > 50) return invalid();
  return {groups,modifier};
}
export function rollFormula(formula, random = Math.random) {
  const {groups,modifier} = parseDiceFormula(formula);
  const dice = groups.flatMap(g => Array.from({length:g.count},() => rollDie(g.sides,random)));
  return {dice,total:dice.reduce((a,b) => a+b,modifier)};
}
export function newSheet() {
  return {
    name: '', className: '', subclass: '', species: '', background: '',
    level: 1, xp: 0, abilities: Object.fromEntries(abilities.map(([id]) => [id, 10])),
    saves: {}, skills: {}, ac: 10, speed: 9, maxHp: 10, hp: 10, tempHp: 0,
    initiativeBonus: 0, spellAbility: 'wis', spellSlots: Array.from({length: 9}, () => ({max: 0, used: 0})),
    spells: [], attacks: [], features: '', equipment: '', notes: '',
    deathSuccess: 0, deathFailure: 0, hitDiceMax: 1, hitDiceUsed: 0, hitDie: 8,
    ...encounterFields()
  };
}
export function normalizeSheet(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new Error('Ficha inválida.');
  const base = newSheet();
  Object.assign(base,encounterFields(input));
  for (const key of ['name','className','subclass','species','background','features','equipment','notes']) {
    if (typeof input[key] === 'string') base[key] = input[key].slice(0, 30000);
  }
  for (const [key,min,max] of [
    ['level',1,20],['xp',0,9999999],['ac',0,99],['speed',0,999],['maxHp',1,9999],
    ['hp',0,9999],['tempHp',0,9999],['initiativeBonus',-20,20],
    ['deathSuccess',0,3],['deathFailure',0,3],['hitDiceMax',1,20],['hitDiceUsed',0,20]
  ]) if (Number.isFinite(Number(input[key])) && input[key] != null) base[key] = Math.trunc(clamp(input[key],min,max));
  base.hp = Math.min(base.hp, base.maxHp);
  base.hitDiceUsed = Math.min(base.hitDiceUsed, base.hitDiceMax);
  if ([6,8,10,12].includes(Number(input.hitDie))) base.hitDie = Number(input.hitDie);
  for (const [id] of abilities) {
    if (input.abilities?.[id] != null) base.abilities[id] = Math.trunc(clamp(input.abilities[id], 1, 30));
    base.saves[id] = !!input.saves?.[id];
  }
  for (const [id] of skills) base.skills[id] = Math.trunc(clamp(input.skills?.[id],0,2));
  if (abilities.some(([id]) => id === input.spellAbility)) base.spellAbility = input.spellAbility;
  base.spellSlots = base.spellSlots.map((slot,i) => {
    const max = Math.trunc(clamp(input.spellSlots?.[i]?.max,0,9));
    return {max, used: Math.trunc(clamp(input.spellSlots?.[i]?.used,0,max))};
  });
  if (Array.isArray(input.spells)) base.spells = input.spells.slice(0,300).filter(x => x && typeof x.name === 'string').map(x => ({
    name: x.name.slice(0,150), level: Math.trunc(clamp(x.level,0,9)), notes: String(x.notes || '').slice(0,3000),
    ...spellDetails(x)
  }));
  if (Array.isArray(input.attacks)) base.attacks = input.attacks.slice(0,100).filter(x => x && typeof x.name === 'string').map(x => ({
    name: x.name.slice(0,150), ability: abilities.some(([id]) => id === x.ability) ? x.ability : 'str',
    proficient: !!x.proficient, bonus: Math.trunc(clamp(x.bonus,-20,20)),
    damage: String(x.damage || '1d6').slice(0,150), damageBonus: Math.trunc(clamp(x.damageBonus,-20,20)),
    damageType: damageTypes.some(([id]) => id === x.damageType) ? x.damageType : ''
  }));
  return base;
}

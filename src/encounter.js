export const conditions = [
  ['blinded','Cego','CE'], ['charmed','Enfeitiçado','EN'], ['deafened','Surdo','SU'],
  ['frightened','Amedrontado','AM'], ['grappled','Agarrado','AG'], ['incapacitated','Incapacitado','IN'],
  ['invisible','Invisível','IV'], ['paralyzed','Paralisado','PA'], ['petrified','Petrificado','PE'],
  ['poisoned','Envenenado','EV'], ['prone','Caído','CA'], ['restrained','Contido','CO'],
  ['stunned','Atordoado','AT'], ['unconscious','Inconsciente','IC'], ['exhaustion','Exaustão','EX']
];
export const damageTypes = [
  ['acid','Ácido'], ['bludgeoning','Contundente'], ['cold','Frio'], ['fire','Fogo'],
  ['force','Energia'], ['lightning','Elétrico'], ['necrotic','Necrótico'], ['piercing','Perfurante'],
  ['poison','Veneno'], ['psychic','Psíquico'], ['radiant','Radiante'], ['slashing','Cortante'], ['thunder','Trovejante']
];
export const actionKinds = [['action','Ação'],['bonus','Ação bônus'],['reaction','Reação']];
const ids = list => new Set(list.map(x => x[0]));
const cleanList = (value,list) => Array.isArray(value)
  ? [...new Set(value.filter(x => ids(list).has(x)))] : [];
export function encounterFields(input = {}) {
  return {
    conditions: cleanList(input.conditions,conditions),
    resistances: cleanList(input.resistances,damageTypes),
    immunities: cleanList(input.immunities,damageTypes),
    vulnerabilities: cleanList(input.vulnerabilities,damageTypes),
    actions: Object.fromEntries(actionKinds.map(([id]) => [id,!!input.actions?.[id]])),
    concentration: typeof input.concentration === 'string' ? input.concentration.slice(0,150) : '',
    concentrationChecks: Array.isArray(input.concentrationChecks)
      ? input.concentrationChecks.slice(0,20).filter(n => Number.isInteger(n) && n >= 10 && n <= 9999) : []
  };
}
export function typedDamage(amount, type, sheet) {
  let n = Math.max(0,Math.floor(amount));
  if (!type || sheet.immunities?.includes(type)) return type ? 0 : n;
  if (sheet.resistances?.includes(type)) n = Math.floor(n / 2);
  if (sheet.vulnerabilities?.includes(type)) n *= 2;
  return n;
}
export const concentrationDC = damage => Math.max(10,Math.floor(damage / 2));
export function queueConcentration(sheet, damage) {
  if (!sheet.concentration || damage <= 0) return sheet;
  if (sheet.hp <= 0 || sheet.conditions?.some(c => ['incapacitated','paralyzed','petrified','stunned','unconscious'].includes(c))) {
    return {...sheet,concentration:'',concentrationChecks:[]};
  }
  return {...sheet,concentrationChecks:[...(sheet.concentrationChecks || []),concentrationDC(damage)].slice(-20)};
}
export function initiativeOrder(entries) {
  return [...entries].sort((a,b) => b.initiative-a.initiative || b.dex-a.dex || a.name.localeCompare(b.name,'pt-BR') || a.id.localeCompare(b.id));
}
export function advanceTurn(encounter) {
  if (!encounter?.order?.length) return encounter;
  const index = (encounter.index + 1) % encounter.order.length;
  return {...encounter,index,round:encounter.round + (index === 0 ? 1 : 0)};
}
export function spellDetails(spell = {}) {
  return {
    range:String(spell.range || '').slice(0,100), duration:String(spell.duration || '').slice(0,100),
    save: ['str','dex','con','int','wis','cha',''].includes(spell.save) ? spell.save : '',
    dc: Number.isInteger(Number(spell.dc)) && Number(spell.dc) > 0 && Number(spell.dc) <= 40 ? Number(spell.dc) : 0,
    concentration: !!spell.concentration,
    action: ['action','bonus','reaction',''].includes(spell.action) ? spell.action : 'action'
  };
}

export const damageTypes = [
  ['acid','Ácido'], ['bludgeoning','Contundente'], ['cold','Frio'], ['fire','Fogo'],
  ['force','Energia'], ['lightning','Elétrico'], ['necrotic','Necrótico'], ['piercing','Perfurante'],
  ['poison','Veneno'], ['psychic','Psíquico'], ['radiant','Radiante'], ['slashing','Cortante'], ['thunder','Trovejante']
];

export function defenseFields(input = {}) {
  const allowed = new Set(damageTypes.map(([id]) => id));
  const list = value => Array.isArray(value) ? [...new Set(value.filter(id => allowed.has(id)))] : [];
  return {resistances:list(input.resistances),immunities:list(input.immunities),vulnerabilities:list(input.vulnerabilities)};
}
export function typedDamage(amount, type, sheet) {
  let n = Math.max(0,Math.floor(amount));
  if (!type || sheet.immunities?.includes(type)) return type ? 0 : n;
  if (sheet.resistances?.includes(type)) n = Math.floor(n / 2);
  if (sheet.vulnerabilities?.includes(type)) n *= 2;
  return n;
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

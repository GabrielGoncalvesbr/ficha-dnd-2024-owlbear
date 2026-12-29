import OBR from '@owlbear-rodeo/sdk';
import { version } from '../package.json';
import { CHAT_PREFIX, ROLLS_PER_PLAYER, chatEntries, rollColor, chatIdentity, chatDay } from './chat.js';
import { attackResult, rollAttackDamage, applyDamageDetailed, applyTypedDamage } from './combat.js';
import { conditions, damageTypes, actionKinds, initiativeOrder, advanceTurn, spellDetails } from './encounter.js';
import { TOKEN_SHEET_KEY, TOKEN_DISPLAY_KEY, isCharacterToken, tokenSheet, makeTokenSheet, tokenImageUrl, tokenDisplay, vitals } from './tokens.js';
import { abilities, skills, mod, proficiency, signed, clamp, skillBonus, rollD20, rollFormula, parseDiceFormula, newSheet, normalizeSheet, classPresets, classSlots, rollDie } from './rules.js';
import './style.css';

const STORAGE = 'ficha-dnd2024-v1';
const app = document.querySelector('#app');
let sheet = newSheet();
let tab = 'combate';
let attackDraft = null;
let attackIndex = null;
let connected = false;
let sceneReady = false;
let characterTokens = [];
let selectedTokenId = null;
let linkedTokenId = null;
let linkedRevision = null;
let tokenDirty = false;
let playerRole = '';
let lastVitals = '';
let pendingVitals = Promise.resolve();
let attackBusy = false;
let pendingDamage = [];
let pendingDamageKey = '';
let localRolls = [];
let roomMetadata = {};
let playerName = '';
let pendingWrites = Promise.resolve();
let localChatKey = 'ficha-dnd2024-chat-local';
let notice = '';
let noticeTimer;
const ENCOUNTER_KEY = 'br.ficha-dnd2024/encounter';
let templates = [];
let templateKey = 'ficha-dnd2024/bestiary';
try { templates = JSON.parse(localStorage.getItem(templateKey) || '[]'); if (!Array.isArray(templates)) templates = []; }
catch { templates = []; }
function loadLocalChat() {
  try {
    const saved = JSON.parse(localStorage.getItem(localChatKey) || '[]');
    localRolls = Array.isArray(saved) ? chatEntries({},saved) : [];
  } catch { localRolls = []; }
}
loadLocalChat();
try {
  const saved = localStorage.getItem(STORAGE);
  if (saved) sheet = normalizeSheet(JSON.parse(saved));
} catch { notice = 'Não foi possível carregar a ficha local.'; }
function save() {
  if (linkedTokenId) {
    tokenDirty = true;
    queueVitals();
    try { localStorage.setItem(tokenDraftKey(linkedTokenId),JSON.stringify({sheet,revision:linkedRevision})); }
    catch { toast('Não foi possível guardar o rascunho local.'); }
    refreshTokenBar();
    return;
  }
  try { localStorage.setItem(STORAGE, JSON.stringify(sheet)); }
  catch { toast('Armazenamento local indisponível. Exporte sua ficha para guardá-la.'); }
}
function queueVitals() {
  const signature = JSON.stringify(vitals(sheet));
  if (signature === lastVitals) return;
  lastVitals = signature;
  const id = linkedTokenId, values = vitals(sheet);
  pendingVitals = pendingVitals.then(async () => {
    if (linkedTokenId !== id) return;
    const revision = globalThis.crypto?.randomUUID?.() || String(Date.now()) + Math.random();
    let updated = null;
    await OBR.scene.items.updateItems([id], items => {
      const token = items[0], data = tokenSheet(token);
      if (!data || data.revision !== linkedRevision) return;
      updated = makeTokenSheet({...data.sheet,...values},revision);
      token.metadata[TOKEN_SHEET_KEY] = updated;
    });
    if (!updated) throw new Error('A ficha do token mudou. Recarregue antes de sincronizar os PV e a CA.');
    if (linkedTokenId !== id) return;
    linkedRevision = revision;
    tokenDirty = JSON.stringify(normalizeSheet(sheet)) !== JSON.stringify(updated.sheet);
    if (tokenDirty) localStorage.setItem(tokenDraftKey(id),JSON.stringify({sheet,revision}));
    else localStorage.removeItem(tokenDraftKey(id));
    refreshTokenBar();
  }).catch(err => {
    lastVitals = '';
    toast(err.message || 'Não foi possível sincronizar os PV e a CA.');
  });
}
function tokenDraftKey(id) { return STORAGE + '/token-draft/' + OBR.room.id + '/' + id; }
function localSheet() {
  try {
    const saved = localStorage.getItem(STORAGE);
    return saved ? normalizeSheet(JSON.parse(saved)) : newSheet();
  } catch { return newSheet(); }
}
function tokenBar() {
  if (!connected) return '';
  if (!sceneReady) return '<p class="muted">Abra uma cena para vincular fichas a tokens.</p>';
  const linked = characterTokens.find(t => t.id === linkedTokenId);
  const selected = characterTokens.find(t => t.id === selectedTokenId);
  const available = characterTokens.filter(t => tokenSheet(t));
  return `<div class="token-bar">
    <strong>Fichas dos tokens</strong>
    <p class="muted">${linkedTokenId ? 'Editando ' + esc(linked?.name || 'token vinculado') + (tokenDirty ? ' · alterações pendentes' : '') : 'Ficha local · sem vínculo'}</p>
    <div class="actions">
    ${selected ? btn(tokenSheet(selected) ? 'Abrir token selecionado' : 'Vincular ficha atual ao token',tokenSheet(selected) ? 'open-token' : 'link-token',`data-id="${esc(selected.id)}"`) : '<small>Selecione um token de personagem na cena.</small>'}
    ${linkedTokenId ? btn('Salvar no token','save-token') + btn('Recarregar token','reload-token') + btn('Voltar à ficha local','local-sheet') : ''}
    </div>
    ${linked && playerRole === 'GM' ? `<label class="field"><span>Indicador no mapa</span>
      <select data-vitals-mode>${[['numbers','PV e CA com valores'],['bar','Barra de PV e CA'],['off','Oculto']].map(([value,label]) =>
        `<option value="${value}" ${tokenDisplay(linked) === value ? 'selected' : ''}>${label}</option>`).join('')}</select></label>` : ''}
    ${available.length ? `<label class="field"><span>Fichas vinculadas nesta cena</span><select data-token-list>
      <option value="">Escolha uma ficha</option>${available.map(t => {
        const name = tokenSheet(t).sheet.name || t.name || 'Ficha sem nome';
        return `<option value="${esc(t.id)}" ${t.id === linkedTokenId ? 'selected' : ''}>${esc(name)}${t.name && t.name !== name ? ' · ' + esc(t.name) : ''}</option>`;
      }).join('')}
    </select></label>` : ''}
    <small>Fichas salvas no token ficam disponíveis aos participantes da cena.</small>
  </div>`;
}
function refreshTokenBar() {
  const bar = document.querySelector('#token-controls');
  if (bar) bar.innerHTML = tokenBar();
}
function updateTokenList(items) {
  characterTokens = items.filter(isCharacterToken);
  refreshTokenBar();
}
async function refreshTokens() {
  if (!sceneReady) return;
  try {
    const [items, selection] = await Promise.all([OBR.scene.items.getItems(),OBR.player.getSelection()]);
    selectedTokenId = selection?.length === 1 ? selection[0] : null;
    updateTokenList(items);
  } catch { toast('Não foi possível carregar os tokens da cena.'); }
}
function canLeaveToken() {
  if (!tokenDirty) return true;
  if (!confirm('Há alterações que ainda não foram salvas no token. Descartá-las?')) return false;
  try { localStorage.removeItem(tokenDraftKey(linkedTokenId)); } catch { /* Sem armazenamento local. */ }
  return true;
}
async function openToken(id, reload = false) {
  await pendingVitals;
  if (!sceneReady || !id || (id === linkedTokenId && !reload)) return;
  if (!canLeaveToken()) return;
  const [item] = await OBR.scene.items.getItems([id]);
  const data = isCharacterToken(item) && tokenSheet(item);
  if (!data) { toast('Este token não possui ficha vinculada.'); return; }
  sheet = data.sheet; linkedTokenId = id; linkedRevision = data.revision; tokenDirty = false;
  lastVitals = JSON.stringify(vitals(sheet));
  try {
    const draft = JSON.parse(localStorage.getItem(tokenDraftKey(id)) || 'null');
    if (draft?.sheet && confirm('Existe um rascunho local deste token. Restaurá-lo?')) {
      sheet = normalizeSheet(draft.sheet); linkedRevision = draft.revision; tokenDirty = true;
    } else if (draft) localStorage.removeItem(tokenDraftKey(id));
  } catch { /* O token continua disponível sem o rascunho. */ }
  attackDraft = null; attackIndex = null; tab = 'combate'; render(); toast('Ficha do token aberta.');
}
async function writeToken(id, create = false) {
  await pendingVitals;
  if (!sceneReady || !id) return;
  const [item] = await OBR.scene.items.getItems([id]);
  if (!isCharacterToken(item)) { toast('Token de personagem não encontrado.'); return; }
  const existing = tokenSheet(item);
  if (create && existing) { toast('Este token já tem uma ficha. Abra-a primeiro.'); return; }
  if (create && tokenDirty) { toast('Salve a ficha atual no token antes de copiá-la para outro.'); return; }
  if (create && !confirm('Vincular a ficha atual a este token? Todos os participantes da cena poderão ver os dados, incluindo notas.')) return;
  if (!create && existing?.revision !== linkedRevision &&
      !confirm('A ficha do token mudou desde que foi aberta. Sobrescrever a versão atual?')) return;
  const revision = globalThis.crypto?.randomUUID?.() || String(Date.now()) + Math.random();
  const nextSheet = create && (!sheet.name || sheet.name === 'Novo personagem')
    ? {...sheet,name: item.name?.trim().slice(0,150) || ''} : sheet;
  const data = makeTokenSheet(nextSheet,revision);
  await OBR.scene.items.updateItems([id], items => {
    for (const token of items) token.metadata[TOKEN_SHEET_KEY] = data;
  });
  linkedTokenId = id; linkedRevision = revision; tokenDirty = false;
  sheet = normalizeSheet(nextSheet);
  lastVitals = JSON.stringify(vitals(sheet));
  try { localStorage.removeItem(tokenDraftKey(id)); } catch { /* Sem armazenamento local. */ }
  await refreshTokens();
  render(); toast('Ficha salva no token.');
}
async function mutateToken(id, transform, expected = null) {
  const revision = globalThis.crypto?.randomUUID?.() || String(Date.now()) + Math.random();
  let result = null;
  await OBR.scene.items.updateItems([id], items => {
    const token = items[0], data = isCharacterToken(token) && tokenSheet(token);
    if (!data || (expected !== null && data.revision !== expected)) return;
    result = makeTokenSheet(transform(data.sheet),revision);
    token.metadata[TOKEN_SHEET_KEY] = result;
  });
  if (!result) throw new Error('A ficha mudou ou não está disponível. Recarregue o token.');
  const [check] = await OBR.scene.items.getItems([id]);
  if (tokenSheet(check)?.revision !== revision) throw new Error('Não foi possível confirmar a alteração no token.');
  return result;
}
async function changeEncounterState(patch) {
  await pendingVitals;
  const id = linkedTokenId;
  if (id) {
    const result = await mutateToken(id,s => ({...s,...patch}),linkedRevision);
    if (linkedTokenId !== id) return;
    sheet = normalizeSheet({...sheet,...patch}); linkedRevision = result.revision;
    tokenDirty = JSON.stringify(sheet) !== JSON.stringify(result.sheet);
    lastVitals = JSON.stringify(vitals(sheet));
    try {
      if (tokenDirty) localStorage.setItem(tokenDraftKey(id),JSON.stringify({sheet,revision:linkedRevision}));
      else localStorage.removeItem(tokenDraftKey(id));
    } catch { toast('Não foi possível guardar o rascunho local.'); }
  } else {
    sheet = normalizeSheet({...sheet,...patch}); save();
  }
  render();
}
function encounterData() {
  const e = roomMetadata[ENCOUNTER_KEY];
  if (!e || !Array.isArray(e.order) || !e.order.length || !Number.isInteger(e.index) ||
      e.index < 0 || e.index >= e.order.length || !Number.isInteger(e.round)) return null;
  return e;
}
function refreshEncounter() {
  const el = document.querySelector('#encounter-controls');
  if (el) el.innerHTML = encounterView();
}
async function saveEncounter(value) {
  if (!connected) return;
  await OBR.room.setMetadata({[ENCOUNTER_KEY]:value});
  roomMetadata = {...roomMetadata,[ENCOUNTER_KEY]:value}; refreshEncounter();
}
function encounterView() {
  const e = encounterData();
  return `<section class="panel encounter-panel"><h2>Ordem de combate</h2>
    ${e ? `<p class="encounter-round">Rodada ${e.round} · ${esc(e.order[e.index].name)}</p>
      <ol class="initiative-list">${e.order.map((p,i) => `<li class="${i === e.index ? 'current-turn' : ''}">
        <span>${esc(p.name)}</span><b>${p.initiative}</b>
        ${playerRole === 'GM' ? btn('↑','move-turn',`data-id="${i}" aria-label="Mover para cima"`) : ''}</li>`).join('')}</ol>` : '<p class="muted">Nenhum combate iniciado.</p>'}
    ${connected && playerRole === 'GM' ? `<div class="actions">
      ${e ? btn('Próximo turno','next-turn') + btn('Encerrar combate','end-encounter') : btn('Iniciar e rolar iniciativas','start-encounter')}
      </div>` : ''}</section>`;
}
function statusView() {
  return `<section class="panel"><h2>Condições e ações</h2>
    <div class="condition-grid">${conditions.map(([id,label,icon]) =>
      `<button type="button" data-action="toggle-condition" data-id="${id}" aria-pressed="${sheet.conditions.includes(id)}">${icon} · ${label}</button>`).join('')}</div>
    <h3>Economia de ações</h3><div class="actions">${actionKinds.map(([id,label]) =>
      `<button type="button" data-action="toggle-action" data-id="${id}" aria-pressed="${sheet.actions[id]}">${label} · ${sheet.actions[id] ? 'usada' : 'disponível'}</button>`).join('')}
    ${btn('Restaurar ações','reset-actions')}</div>
    <h3>Concentração</h3><p class="muted">${esc(sheet.concentration || 'Nenhuma magia em concentração.')}</p>
    ${sheet.concentration ? btn('Encerrar concentração','end-concentration') : ''}
  </section>`;
}
function defensesView() {
  return `<section class="panel"><h2>Defesas por tipo de dano</h2>
    ${[['resistances','Resistências'],['immunities','Imunidades'],['vulnerabilities','Vulnerabilidades']].map(([key,label]) =>
      `<details data-section="defense-${key}"><summary>${label}</summary><div class="condition-grid">
      ${damageTypes.map(([id,name]) => `<label><input type="checkbox" data-defense="${key}:${id}" ${sheet[key].includes(id) ? 'checked' : ''}> ${name}</label>`).join('')}
      </div></details>`).join('')}</section>`;
}
function bestiaryView() {
  return `<section class="panel"><h2>Bestiário local</h2>
    <p class="muted">Guarde modelos neste navegador para reutilizar em novas fichas.</p>
    ${btn('Guardar ficha como modelo','save-template')}
    ${templates.map((t,i) => `<article class="entry"><strong>${esc(t.name)}</strong><div class="actions">
      ${btn('Usar modelo','use-template',`data-id="${i}"`)}${btn('Remover','delete-template',`data-id="${i}" class="quiet"`)}
      </div></article>`).join('')}</section>`;
}
function historyView() {
  const entries = chatEntries(roomMetadata,localRolls).slice().reverse();
  return `<section class="panel"><h2>Histórico de combate</h2>
    ${entries.length ? `<ol class="history-list">${entries.map(e => `<li><strong>${esc(e.name)}</strong> · ${esc(e.label)}
      ${e.kind === 'event' ? '' : ' · ' + e.total}<small>${esc(e.detail)} · ${esc(new Date(e.time).toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'}))}</small></li>`).join('')}</ol>`
      : '<p class="muted">Ainda não há eventos registrados.</p>'}</section>`;
}
function recordEvent(label,detail,actor = null) { return record(label,0,detail,null,actor,'event'); }
function toast(message) {
  notice = message;
  const el = document.querySelector('#notice');
  if (el) el.textContent = message;
  clearTimeout(noticeTimer);
  noticeTimer = setTimeout(() => {
    notice = '';
    const target = document.querySelector('#notice');
    if (target) target.textContent = '';
  }, 4500);
}
const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const field = (label, key, type = 'text', min = '', max = '') =>
  `<label class="field"><span>${label}</span><input data-field="${key}" type="${type}" value="${esc(sheet[key])}" ${type === 'number' ? `min="${min}" max="${max}" step="1"` : ''}></label>`;
const num = (label,key,min,max) => field(label,key,'number',min,max);
const area = (label,key) => `<label class="field"><span>${label}</span><textarea data-field="${key}" rows="5">${esc(sheet[key])}</textarea></label>`;
const btn = (label, action, extra = '') => `<button type="button" data-action="${action}" ${extra}>${label}</button>`;
const abilityOptions = selected => abilities.map(([id,name]) => `<option value="${id}" ${id === selected ? 'selected' : ''}>${name}</option>`).join('');
function summary() {
  return `<section class="panel"><h2>Identidade</h2>
    <form id="class-form"><label class="field"><span>Classe inicial para configurar proficiências</span>
    <select name="className" required><option value="">Selecione uma classe</option>
    ${Object.keys(classPresets).map(name => `<option ${sheet.className === name ? 'selected' : ''}>${name}</option>`).join('')}</select></label>
    <button>Aplicar classe</button></form><div class="grid two">
    ${field('Nome','name')}${field('Classe','className')}${field('Subclasse','subclass')}
    ${field('Espécie','species')}${field('Antecedente','background')}${num('Nível','level',1,20)}
    ${num('Experiência','xp',0,9999999)}${num('Bônus extra de iniciativa','initiativeBonus',-20,20)}
  </div></section>
  <section class="panel"><h2>Descanso e sobrevivência</h2>
  <div class="grid two">${num('Dados de vida totais','hitDiceMax',1,20)}${num('Dados de vida gastos','hitDiceUsed',0,sheet.hitDiceMax)}
  ${num('Sucessos contra a morte','deathSuccess',0,3)}${num('Falhas contra a morte','deathFailure',0,3)}</div>
  <label class="field"><span>Tipo de dado de vida</span><select data-field="hitDie">${[6,8,10,12].map(n => `<option value="${n}" ${sheet.hitDie === n ? 'selected' : ''}>d${n}</option>`).join('')}</select></label>
  <div class="actions">${btn('Gastar dado de vida','hit-die')}${btn('Teste contra a morte','death')}${btn('Descanso longo','rest')}</div>
  <p class="muted">O descanso longo recupera PV, dados de vida gastos e espaços de magia. Confirme as condições de descanso com o mestre.</p></section>`;
}
function combatView() {
  return `<div id="encounter-controls">${encounterView()}</div>${statusView()}
  <section class="panel combat-panel"><h2>Combate</h2>
    <div class="combat-stats">
      <div class="stat-box shield"><span>Classe de armadura</span>
        <input aria-label="Classe de armadura" data-field="ac" type="number" min="0" max="99" value="${sheet.ac}"></div>
      <div class="stat-box"><span>Iniciativa</span>
        ${btn(signed(mod(sheet.abilities.dex)+sheet.initiativeBonus),'initiative')}</div>
      <div class="stat-box"><span>Deslocamento</span>
        <input aria-label="Deslocamento em metros" data-field="speed" type="number" min="0" max="999" value="${sheet.speed}"><small>metros</small></div>
    </div>
    <div class="grid three hp-grid">${num('PV atuais','hp',0,sheet.maxHp)}${num('PV máximos','maxHp',1,9999)}${num('PV temporários','tempHp',0,9999)}</div>
    <div class="actions">${btn('Dano / cura','health')}</div>
    <form id="health-form" hidden><label class="field"><span>Quantidade</span><input name="amount" type="number" min="1" max="9999" value="1" required></label>
    <div class="actions"><button name="kind" value="damage">Aplicar dano</button><button name="kind" value="heal">Curar</button></div></form>
  </section>
  <div class="combat-columns"><div class="sheet-column">
    <details class="sheet-details" data-section="identity"><summary>Dados do personagem e descanso</summary>${summary()}</details>
    ${attacksView()}
    <details class="sheet-details" data-section="chat"><summary>Chat de rolagens e histórico</summary>${rollsView()}</details>
    <details class="sheet-details" data-section="combat-history"><summary>Histórico de combate</summary><div id="combat-history">${historyView()}</div></details>
  </div><div class="sheet-column">${abilitiesView()}</div></div>`;
}
function equipmentView() {
  return `<div class="equipment-view"><section class="panel"><h2>Equipamentos</h2>${area('Inventário e moedas','equipment')}</section>
    <section class="panel"><h2>Características e habilidades</h2>${area('Características de classe, espécie e talentos','features')}</section>
    <section class="panel"><h2>Personalidade e anotações</h2>${area('Notas do personagem','notes')}</section>
    ${defensesView()}${bestiaryView()}</div>`;
}
function abilitiesView() {
  return `<section class="panel"><h2>Atributos e salvaguardas</h2><div class="ability-grid">
    ${abilities.map(([id,name]) => `<article class="ability"><strong>${name}</strong>
      <input aria-label="Valor de ${name}" data-ability="${id}" type="number" min="1" max="30" value="${sheet.abilities[id]}">
      ${btn(signed(mod(sheet.abilities[id]))+' · Teste','ability',`data-id="${id}"`)}
      <label><input type="checkbox" data-save="${id}" ${sheet.saves[id] ? 'checked' : ''}> Proficiente</label>
      ${btn('Salvaguarda '+signed(mod(sheet.abilities[id])+(sheet.saves[id] ? proficiency(sheet.level) : 0)),'save',`data-id="${id}"`)}
    </article>`).join('')}
  </div></section><section class="panel"><h2>Perícias</h2><p class="muted">Selecione o grau de treinamento para cada perícia.</p>
  ${skills.map(([id,name,ability]) => `<div class="skill-row"><div><strong>${name}</strong><small>${abilities.find(a => a[0] === ability)[2]}</small></div>
    <select aria-label="Treinamento em ${name}" data-skill="${id}">
    ${['Sem proficiência','Proficiente','Especialista'].map((v,i) => `<option value="${i}" ${(sheet.skills[id] || 0) === i ? 'selected' : ''}>${v}</option>`).join('')}</select>
    ${btn(signed(skillBonus(sheet,id)),'skill',`data-id="${id}"`)}</div>`).join('')}</section>`;
}
function attacksView() {
  return `<section class="panel"><h2>Ataques</h2>
    ${sheet.attacks.map((a,i) => `<article class="entry">
      <strong>${esc(a.name)}</strong><p class="muted">Dano ${esc(a.damage)} ${signed(a.damageBonus)} · ${esc(damageTypes.find(([id]) => id === a.damageType)?.[1] || 'Sem tipo')}</p>
      <div class="actions">${btn('Mirar e atacar '+signed(mod(sheet.abilities[a.ability])+(a.proficient ? proficiency(sheet.level) : 0)+a.bonus),'attack',`data-id="${i}"`)}
      ${btn('Rolar dano','damage',`data-id="${i}"`)}${btn('Editar','edit-attack',`data-id="${i}"`)}
      ${btn('Remover','remove-attack',`data-id="${i}" class="quiet"`)}</div>
    </article>`).join('')}
    ${attackDraft ? attackForm() : btn('+ Adicionar ataque','add-attack')}</section>`;
}
function attackForm() {
  const a = attackDraft;
  return `<form id="attack-form" class="entry">
    <h3>${attackIndex === null ? 'Novo ataque' : 'Editar ataque'}</h3>
    <div class="grid two"><label class="field"><span>Nome</span><input name="name" data-draft="name" required maxlength="150" value="${esc(a.name)}"></label>
    <label class="field"><span>Atributo</span><select name="ability" data-draft="ability">${abilityOptions(a.ability)}</select></label>
    <label class="field"><span>Dano (ex. 1d6+1d8)</span><input name="damage" data-draft="damage" maxlength="150" required value="${esc(a.damage)}"></label>
    <label class="field"><span>Modificador de dano</span><input name="damageBonus" data-draft="damageBonus" type="number" min="-20" max="20" required value="${a.damageBonus}"></label>
    <label class="field"><span>Tipo de dano</span><select data-draft="damageType">
      <option value="">Sem tipo</option>${damageTypes.map(([id,label]) => `<option value="${id}" ${a.damageType === id ? 'selected' : ''}>${label}</option>`).join('')}</select></label>
    <label class="field"><span>Bônus extra de ataque</span><input name="bonus" data-draft="bonus" type="number" min="-20" max="20" required value="${a.bonus}"></label>
    <label><input type="checkbox" data-draft="proficient" ${a.proficient ? 'checked' : ''}> Proficiente</label></div>
    <p class="muted">Adicione dados diferentes ou digite a fórmula, como 2d6+1d8+3.</p>
    <div class="actions">${btn('+ Adicionar dado','add-damage-die')}<button type="submit">Salvar ataque</button>${btn('Cancelar','cancel-attack')}</div>
  </form>`;
}
function spellsView() {
  return `<section class="panel"><h2>Conjuração</h2>
  <label class="field"><span>Atributo de conjuração</span><select data-field="spellAbility">${abilityOptions(sheet.spellAbility)}</select></label>
  <div class="stats"><span>CD <b>${8+proficiency(sheet.level)+mod(sheet.abilities[sheet.spellAbility])}</b></span>
  ${btn('Ataque mágico '+signed(proficiency(sheet.level)+mod(sheet.abilities[sheet.spellAbility])),'spell-attack')}</div>
  <div class="actions spell-tools">${btn('Calcular espaços pela classe e nível','class-slots')}</div>
  <p class="muted">Os espaços podem ser ajustados em cada círculo.</p></section>
  <section class="panel spellbook"><h2>Magias por círculo</h2>
    ${Array.from({length:10},(_,level) => {
      const slot = sheet.spellSlots[level-1];
      const spells = sheet.spells.map((s,i) => ({...s,i})).filter(s => s.level === level);
      return `<section class="spell-circle" id="circle-${level}">
        <div class="circle-heading"><h3>${level === 0 ? 'Truques' : level + 'º círculo'}</h3>
        ${btn('+ Magia','add-spell',`data-id="${level}"`)}</div>
        ${slot ? `<div class="circle-slots"><span>Espaços</span>
          <label>Máx. <input aria-label="Espaços máximos do círculo ${level}" type="number" min="0" max="9" data-slot="${level-1}:max" value="${slot.max}"></label>
          <label>Usados <input aria-label="Espaços usados do círculo ${level}" type="number" min="0" max="${slot.max}" data-slot="${level-1}:used" value="${slot.used}"></label></div>` : ''}
        ${spells.length ? spells.map(s => `<article class="spell-entry">
          <div class="spell-entry-head"><strong>${esc(s.name || 'Magia sem nome')}</strong>
          ${btn('Conjurar','cast',`data-id="${s.i}"`)}</div>
          <p class="muted">${[s.range && 'Alcance: ' + esc(s.range),s.duration && 'Duração: ' + esc(s.duration),
            s.concentration && 'Concentração',s.save && 'Salvaguarda · CD ' + (s.dc || 8+proficiency(sheet.level)+mod(sheet.abilities[sheet.spellAbility]))].filter(Boolean).join(' · ')}</p>
          ${level > 0 ? `<label class="field"><span>Espaço usado</span><select data-cast-slot="${s.i}">
            ${sheet.spellSlots.map((slot,n) => n+1 >= level && slot.used < slot.max ?
              `<option value="${n+1}">${n+1}º círculo</option>` : '').join('') || '<option value="">Sem espaço disponível</option>'}
          </select></label>` : ''}
          <details data-section="spell-${s.i}"><summary>Editar magia</summary>
            <label class="field"><span>Nome</span><input data-spell="${s.i}:name" value="${esc(s.name)}"></label>
            <label class="field"><span>Círculo</span><select data-spell="${s.i}:level">
              ${Array.from({length:10},(_,n) => `<option value="${n}" ${n === level ? 'selected' : ''}>${n === 0 ? 'Truque' : n + 'º círculo'}</option>`).join('')}
            </select></label>
            <div class="grid two">
              <label class="field"><span>Alcance</span><input data-spell="${s.i}:range" value="${esc(s.range)}"></label>
              <label class="field"><span>Duração</span><input data-spell="${s.i}:duration" value="${esc(s.duration)}"></label>
              <label class="field"><span>Salvaguarda</span><select data-spell="${s.i}:save">
                <option value="">Nenhuma</option>${abilities.map(([id,name]) => `<option value="${id}" ${s.save === id ? 'selected' : ''}>${name}</option>`).join('')}
              </select></label>
              <label class="field"><span>CD fixa (0 = ficha)</span><input type="number" min="0" max="40" data-spell="${s.i}:dc" value="${s.dc || 0}"></label>
              <label class="field"><span>Tempo de conjuração</span><select data-spell="${s.i}:action">
                <option value="">Outro</option>${actionKinds.map(([id,name]) => `<option value="${id}" ${s.action === id ? 'selected' : ''}>${name}</option>`).join('')}
              </select></label>
              <label><input type="checkbox" data-spell="${s.i}:concentration" ${s.concentration ? 'checked' : ''}> Concentração</label>
            </div>
            <label class="field"><span>Notas</span><textarea data-spell="${s.i}:notes">${esc(s.notes)}</textarea></label>
            ${btn('Remover','remove-spell',`data-id="${s.i}" class="quiet"`)}
          </details></article>`).join('') : '<p class="circle-empty">Nenhuma magia neste círculo.</p>'}
      </section>`;
    }).join('')}
  </section>`;
}
function render() {
  const openSections = new Set([...app.querySelectorAll('details[open][data-section]')].map(el => el.dataset.section));
  const tabs = [['combate','Ataques e testes'],['equipamentos','Equipamentos e habilidades'],['magias','Magias']];
  const content = tab === 'combate' ? combatView() : tab === 'equipamentos' ? equipmentView() : spellsView();
  const portrait = tokenImageUrl(characterTokens.find(t => t.id === linkedTokenId));
  app.innerHTML = `<header><div class="brand"><img class="sheet-portrait" src="${esc(portrait || import.meta.env.BASE_URL + 'icon.svg')}" data-fallback="${esc(import.meta.env.BASE_URL + 'icon.svg')}" alt="${portrait ? 'Token vinculado' : ''}"><div class="brand-name"><p class="eyebrow">Ficha de personagem · D&D 2024</p><h1>${esc(sheet.name || 'Ficha de personagem')}</h1></div>${btn('✎ Editar nome','edit-name', 'class="edit-name"')}</div>
    <div class="stats"><span>Nível <b>${sheet.level}</b></span><span>Prof. <b>${signed(proficiency(sheet.level))}</b></span><span>Percepção passiva <b>${10+skillBonus(sheet,'perception')}</b></span></div>
    <p class="connection">${connected ? '● Conectado ao Owlbear' : 'Modo local'} · v${esc(version)}</p></header>
    ${pendingDamageView()}
    <div id="token-controls">${tokenBar()}</div>
    <nav aria-label="Seções da ficha">${tabs.map(([id,label]) => btn(label,'tab',`data-id="${id}" class="${tab === id ? 'active' : ''}"`)).join('')}</nav>
    <main>${content}</main><footer><div class="actions">${btn('Exportar ficha','export')}${btn('Importar ficha','import')}
    <input id="import-file" type="file" accept=".json,application/json" hidden></div><div id="notice" role="status">${esc(notice)}</div></footer>`;
  for (const el of app.querySelectorAll('details[data-section]')) if (openSections.has(el.dataset.section)) el.open = true;
  if (tab === 'combate') {
    const log = document.querySelector('#roll-chat');
    log.scrollTop = log.scrollHeight;
  }
}
app.addEventListener('error', e => {
  const img = e.target;
  if (img instanceof HTMLImageElement && img.dataset.fallback) {
    const fallback = img.dataset.fallback;
    delete img.dataset.fallback;
    img.src = fallback;
  }
}, true);
function rollsView() {
  return `<section class="panel"><h2>Rolagem livre</h2>
  <form id="formula-form"><label class="field"><span>Fórmula</span><input name="formula" value="1d20" required></label><button>Rolar</button></form>
  <p class="muted">Os testes oferecem opções de vantagem, desvantagem e bônus adicional antes de rolar.</p>
  <p class="muted">As rolagens compartilhadas geram notificações para a sala.</p></section>
  <section class="panel chat-panel"><div class="chat-title"><span class="chat-title-icon" aria-hidden="true">◇</span><h2>Chat de rolagens</h2></div>
  <p class="muted">Histórico da sala · 1 natural em vermelho e 20 natural em verde.</p>
  <div id="roll-chat" class="roll-chat" role="log" aria-live="polite">${chatMarkup()}</div></section>`;
}
function chatMarkup() {
  const entries = chatEntries(roomMetadata,localRolls).filter(h => h.kind !== 'event');
  if (!entries.length) return '<div class="chat-empty"><span aria-hidden="true">◇</span><strong>Nenhuma rolagem ainda</strong><small>As próximas rolagens aparecerão aqui.</small></div>';
  let previousDay = '';
  return entries.map(h => {
    const color = rollColor(h.natural);
    const tag = h.natural === 1 ? '1 natural' : h.natural === 20 ? '20 natural' : '';
    const identity = chatIdentity(h.name);
    const day = chatDay(h.time);
    const divider = day !== previousDay ? `<div class="chat-day"><span>${esc(day)}</span></div>` : '';
    previousDay = day;
    const time = new Date(h.time).toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'});
    return `${divider}<article class="roll-message ${color}">
      <div class="roll-heading"><span class="roll-avatar avatar-${identity.color}" aria-hidden="true">${esc(identity.initials)}</span>
      <div class="roll-author"><strong>${esc(h.name)}</strong><small>${h.player ? 'Jogador: ' + esc(h.player) : 'Personagem'}</small></div>
      <time datetime="${new Date(h.time).toISOString()}">${esc(time)}</time></div>
      <div class="roll-result"><div class="roll-description"><span>${esc(h.label)}</span>
      ${h.detail ? `<small>Dados: ${esc(h.detail)}</small>` : ''}</div>
      <div class="roll-total"><small>Resultado</small><b>${h.total}</b></div></div>
      ${tag ? `<span class="roll-badge">${esc(tag)}</span>` : ''}</article>`;
  }).join('');
}
function refreshChat() {
  const log = document.querySelector('#roll-chat');
  if (log) {
    const atBottom = log.scrollHeight - log.scrollTop - log.clientHeight < 40;
    const top = log.scrollTop;
    log.innerHTML = chatMarkup();
    log.scrollTop = atBottom ? log.scrollHeight : top;
  }
}
async function record(label, total, detail, natural = null, actor = null, kind = 'roll') {
  const entry = {
    id: globalThis.crypto?.randomUUID?.() || Date.now()+'-'+Math.random().toString(36).slice(2),
    time: Date.now(), name: (actor?.name || sheet.name || 'Personagem').slice(0,150),
    player: playerName.slice(0,100), label: String(label).slice(0,150),
    total, detail: String(detail).slice(0,500), natural, kind
  };
  if (!connected) toast(`${label}: ${total} (${detail})`);
  if (connected && kind !== 'event') {
    const who = entry.player && entry.player !== entry.name ? `${entry.name} (${entry.player})` : entry.name;
    try {
      await OBR.broadcast.sendMessage('br.ficha-dnd2024/roll', {
        message: `${who}: ${entry.label} — ${total} (${entry.detail})`, natural,
        roll: { name: entry.name, player: entry.player, label: entry.label, total,
          detail: entry.detail, tokenId: actor ? actor.id : linkedTokenId }
      }, { destination: 'ALL' });
    } catch { toast('Não foi possível enviar a notificação da rolagem.'); }
  }
  if (connected && OBR.player.id) {
    const key = CHAT_PREFIX + OBR.player.id;
    const write = pendingWrites.then(async () => {
      const metadata = await OBR.room.getMetadata();
      const previous = Array.isArray(metadata[key]) ? metadata[key] : [];
      const entries = [...previous,entry].slice(-ROLLS_PER_PLAYER);
      await OBR.room.setMetadata({[key]: entries});
      roomMetadata = {...roomMetadata, [key]: entries};
      refreshChat();
      refreshHistory();
    });
    pendingWrites = write.catch(() => {});
    try {
      await write;
      return;
    } catch { toast('Não foi possível salvar na sala. Rolagem mantida localmente.'); }
  }
  localRolls = [...localRolls,entry].slice(-200);
  try { localStorage.setItem(localChatKey,JSON.stringify(localRolls)); } catch { /* Histórico disponível nesta sessão. */ }
  refreshChat();
  refreshHistory();
}
function refreshHistory() {
  const el = document.querySelector('#combat-history');
  if (el) el.innerHTML = historyView();
}
function prepareRoll(label, bonus, targets = null) {
  const dialog = document.querySelector('#roll-dialog');
  const form = dialog.querySelector('form');
  if (dialog.open) return Promise.resolve(null);
  form.reset();
  dialog.returnValue = 'cancel';
  dialog.querySelector('#roll-title').textContent = label;
  dialog.querySelector('#roll-description').textContent = 'Bônus da ficha ' + signed(bonus);
  const targetField = dialog.querySelector('#target-field');
  const targetSelect = dialog.querySelector('#attack-target');
  targetField.hidden = !targets;
  targetSelect.replaceChildren(new Option('Sem alvo · somente rolar', ''));
  if (targets) {
    dialog.querySelector('#target-hint').textContent = targets.length
      ? 'Escolha uma ficha vinculada. O token selecionado no mapa será pré-selecionado.'
      : 'Nenhum outro token com ficha vinculada está disponível.';
    for (const token of targets) {
      const name = tokenSheet(token)?.sheet.name || token.name || 'Personagem';
      targetSelect.add(new Option(name + (token.name && token.name !== name ? ' · ' + token.name : ''),token.id));
    }
    targetSelect.value = targets.some(t => t.id === selectedTokenId) ? selectedTokenId : '';
  }
  return new Promise(resolve => {
    dialog.addEventListener('close', () => {
      if (dialog.returnValue !== 'roll') { resolve(null); return; }
      const data = new FormData(form);
      const extra = Math.trunc(clamp(data.get('extra'),-99,99));
      const totalBonus = bonus + extra;
      const mode = ['normal','adv','dis'].includes(data.get('mode')) ? data.get('mode') : 'normal';
      resolve({ ...rollD20(totalBonus,mode), bonus: totalBonus, mode,
        targetId: targets ? String(data.get('target') || '') : '' });
    }, { once: true });
    dialog.showModal();
  });
}
function persistDamage() {
  if (!pendingDamageKey) return;
  try { localStorage.setItem(pendingDamageKey,JSON.stringify(pendingDamage)); }
  catch { toast('Não foi possível guardar os danos pendentes neste navegador.'); }
}
function loadDamageQueue() {
  pendingDamageKey = STORAGE + '/damage/' + OBR.room.id + '/' + OBR.player.id;
  try {
    const saved = JSON.parse(localStorage.getItem(pendingDamageKey) || '[]');
    pendingDamage = Array.isArray(saved) ? saved.filter(p => p && typeof p.id === 'string' &&
      typeof p.targetId === 'string' && p.attack && typeof p.attack.damage === 'string')
      .map(p => ({...p,status: p.status === 'applying' ? 'uncertain' : p.status})) : [];
  } catch { pendingDamage = []; }
}
function pendingDamageView() {
  if (!pendingDamage.length) return '';
  return `<section class="panel pending-damage"><h2>Danos pendentes</h2>
    ${pendingDamage.map(p => `<article class="entry">
      <strong>${esc(p.attack.name)}${p.critical ? ' · Crítico' : ''}</strong>
      <p class="muted">Alvo: ${esc(p.targetName)} · ${esc(p.actorName)}</p>
      ${p.status === 'uncertain' ? '<p class="muted">Confira os PV do alvo antes de continuar. A aplicação anterior não foi confirmada.</p>' : ''}
      <div class="actions">
      ${p.status === 'ready' ? btn('Rolar o dano','roll-pending-damage',`data-id="${esc(p.id)}"`) : ''}
      ${['applying','checking'].includes(p.status) ? '' : btn('Descartar','discard-pending-damage',`data-id="${esc(p.id)}" class="quiet"`)}
      </div></article>`).join('')}</section>`;
}
async function targetedAttack(attack) {
  if (attackBusy) return;
  attackBusy = true;
  try {
    const bonus = mod(sheet.abilities[attack.ability]) + (attack.proficient ? proficiency(sheet.level) : 0) + attack.bonus;
    const targets = connected && sceneReady
      ? characterTokens.filter(t => t.id !== linkedTokenId && (t.visible || playerRole === 'GM') && tokenSheet(t))
      : [];
    const roll = await prepareRoll(attack.name,bonus,targets);
    if (!roll) return;
    const choice = roll.mode === 'adv' ? ' · vantagem' : roll.mode === 'dis' ? ' · desvantagem' : '';
    const detail = roll.dice.join(', ') + ' ' + signed(roll.bonus) + choice;
    if (!roll.targetId) { await record(attack.name,roll.total,detail,roll.die); return; }
    if (!targets.some(t => t.id === roll.targetId)) throw new Error('Alvo inválido.');
    const [token] = await OBR.scene.items.getItems([roll.targetId]);
    const data = isCharacterToken(token) && tokenSheet(token);
    if (!data) throw new Error('A ficha do alvo não está disponível.');
    const targetName = data.sheet.name || token.name || 'Alvo';
    const result = attackResult(roll,data.sheet);
    if (result.hit) {
      pendingDamage.push({
        id: globalThis.crypto?.randomUUID?.() || String(Date.now()) + Math.random(),
        targetId: token.id, targetName, attack, critical: result.critical,
        actorName: sheet.name || 'Personagem', actorId: linkedTokenId, status: 'ready'
      });
      persistDamage();
      render();
      document.querySelector('.pending-damage')?.scrollIntoView({block:'nearest',behavior:'smooth'});
    }
    await record(attack.name,roll.total,detail + ' · ' + targetName + ' · ' +
      (result.hit ? (result.critical ? 'Crítico · dano pendente' : 'Acerto · dano pendente') : 'Errou'),roll.die);
    if (result.hit) toast('Acertou! Role o dano quando quiser.');
  } finally { attackBusy = false; }
}
async function rollPendingDamage(id) {
  const entry = pendingDamage.find(p => p.id === id);
  if (!entry || entry.status !== 'ready') return;
  entry.status = 'checking'; render();
  let rolled;
  try {
    await pendingVitals;
    const [target] = await OBR.scene.items.getItems([entry.targetId]);
    if (!isCharacterToken(target) || !tokenSheet(target)) throw new Error('A ficha do alvo não está disponível.');
    rolled = rollAttackDamage(entry.attack,entry.critical);
  } catch (err) { entry.status = 'ready'; render(); throw err; }
  entry.status = 'applying';
  persistDamage(); render();
  const revision = globalThis.crypto?.randomUUID?.() || String(Date.now()) + Math.random();
  let resolved;
  try {
    let updated = false;
    await OBR.scene.items.updateItems([entry.targetId], items => {
      const token = items[0], data = isCharacterToken(token) && tokenSheet(token);
      if (!data) return;
      resolved = applyTypedDamage(data.sheet,rolled.damage,entry.attack.damageType);
      token.metadata[TOKEN_SHEET_KEY] = makeTokenSheet(resolved.sheet,revision);
      updated = true;
    });
    const [check] = await OBR.scene.items.getItems([entry.targetId]);
    if (!updated || tokenSheet(check)?.revision !== revision) throw new Error('Dano não confirmado.');
  } catch {
    entry.status = 'uncertain';
    persistDamage(); render();
    throw new Error('Não foi possível confirmar o dano. Confira os PV do alvo antes de repetir.');
  }
  pendingDamage = pendingDamage.filter(p => p.id !== id);
  persistDamage(); render();
  const modifier = parseDiceFormula(entry.attack.damage).modifier + entry.attack.damageBonus;
  await record('Dano · ' + entry.attack.name,resolved.amount,rolled.dice.join(', ') + ' ' + signed(modifier) + ' · ' + entry.targetName +
    (resolved.amount !== rolled.damage ? ' · bruto ' + rolled.damage : ''),
    null,{name:entry.actorName,id:entry.actorId});
  if (resolved.concentration) {
    const c = resolved.concentration;
    await recordEvent('Concentração',c.ended ? 'Encerrada' : `CD ${c.dc} · ${c.roll} · ${c.success ? 'sucesso' : 'falha'}`,
      {name:entry.targetName,id:entry.targetId});
  }
  toast('Dano aplicado a ' + entry.targetName + '.');
}
async function d20(label,bonus) {
  const r = await prepareRoll(label,bonus);
  if (!r) return;
  const choice = r.mode === 'adv' ? ' · vantagem' : r.mode === 'dis' ? ' · desvantagem' : '';
  return record(label,r.total,`${r.dice.join(', ')} ${signed(r.bonus)}${choice}`,r.die);
}
function commit() {
  sheet = normalizeSheet(sheet);
  save();
  render();
}
async function logConcentration(result, actor = null) {
  if (!result) return;
  await recordEvent('Concentração',result.ended ? 'Encerrada' :
    `CD ${result.dc} · ${result.roll} · ${result.success ? 'sucesso' : 'falha'}`,actor);
}
async function restoreTurnActions(id) {
  if (id === linkedTokenId) await changeEncounterState({actions:{}});
  else await mutateToken(id,s => ({...s,actions:{}}));
}
async function startEncounter() {
  if (!connected || playerRole !== 'GM' || !sceneReady) return;
  const items = await OBR.scene.items.getItems();
  const order = initiativeOrder(items.filter(t => isCharacterToken(t) && t.visible && tokenSheet(t)).map(t => {
    const s = tokenSheet(t).sheet;
    return {id:t.id,name:s.name,initiative:rollD20(mod(s.abilities.dex)+s.initiativeBonus).total,dex:s.abilities.dex};
  }));
  if (!order.length) { toast('Nenhum token com ficha na cena.'); return; }
  await saveEncounter({round:1,index:0,order});
  await restoreTurnActions(order[0].id);
  await recordEvent('Início de combate',order.map(p => p.name+' '+p.initiative).join(' · '));
  render();
}
async function nextTurn() {
  if (!connected || playerRole !== 'GM') return;
  const e = encounterData();
  if (!e) return;
  const items = await OBR.scene.items.getItems();
  const live = new Set(items.filter(t => isCharacterToken(t) && t.visible && tokenSheet(t)).map(t => t.id));
  const order = e.order.filter(p => live.has(p.id));
  if (!order.length) { await saveEncounter(null); render(); return; }
  let next;
  if (live.has(e.order[e.index].id)) {
    next = advanceTurn({...e,order,index:order.findIndex(p => p.id === e.order[e.index].id)});
  } else {
    const following = [...e.order.slice(e.index+1),...e.order.slice(0,e.index+1)].find(p => live.has(p.id));
    next = {...e,order,index:order.findIndex(p => p.id === following.id),
      round:e.round + (e.order.indexOf(following) <= e.index ? 1 : 0)};
  }
  await restoreTurnActions(next.order[next.index].id);
  await saveEncounter(next);
  await recordEvent('Turno',`Rodada ${next.round} · ${next.order[next.index].name}`);
  render();
}
app.addEventListener('change', async e => {
  const el = e.target;
  const d = el.dataset;
  if (d.defense) {
    const [key,id] = d.defense.split(':');
    if (!['resistances','immunities','vulnerabilities'].includes(key) || !damageTypes.some(x => x[0] === id)) return;
    const values = new Set(sheet[key]);
    if (el.checked) values.add(id); else values.delete(id);
    try { await changeEncounterState({[key]:[...values]}); }
    catch (err) { toast(err.message); render(); }
    return;
  }
  if (d.vitalsMode !== undefined) {
    const id = linkedTokenId;
    if (!id || playerRole !== 'GM' || !['numbers','bar','off'].includes(el.value)) return;
    try {
      const mode = el.value;
      await OBR.scene.items.updateItems([id], items => {
        for (const token of items) token.metadata[TOKEN_DISPLAY_KEY] = mode;
      });
      await refreshTokens();
    } catch { toast('Não foi possível alterar o indicador.'); refreshTokenBar(); }
    return;
  }
  if (d.tokenList !== undefined) {
    try { if (el.value) await openToken(el.value); }
    catch { toast('Não foi possível abrir a ficha do token.'); }
    refreshTokenBar();
    return;
  }
  if (el.id === 'import-file') {
    const file = el.files[0];
    if (!file) return;
    try {
      if (file.size > 1000000) throw new Error('Arquivo muito grande.');
      const imported = normalizeSheet(JSON.parse(await file.text()));
      if (confirm('Substituir a ficha atual pela ficha importada?')) { sheet = imported; commit(); toast('Ficha importada.'); }
    } catch (err) { toast(err.message || 'Arquivo inválido.'); }
    el.value = '';
    return;
  }
  if (d.draft && attackDraft) { updateAttackDraft(el); return; }
  if (d.field) sheet[d.field] = el.type === 'number' || d.field === 'hitDie' ? Number(el.value) : el.value;
  else if (d.ability) sheet.abilities[d.ability] = Number(el.value);
  else if (d.save) sheet.saves[d.save] = el.checked;
  else if (d.skill) sheet.skills[d.skill] = Number(el.value);
  else if (d.slot) {
    const [i,k] = d.slot.split(':'); sheet.spellSlots[i][k] = Number(el.value);
  } else if (d.attack || d.spell) {
    const [i,k] = (d.attack || d.spell).split(':');
    const item = d.attack ? sheet.attacks[i] : sheet.spells[i];
    item[k] = el.type === 'checkbox' ? el.checked : el.type === 'number' || (d.spell && k === 'level') ? Number(el.value) : el.value;
  } else return;
  sheet = normalizeSheet(sheet);
  save();
  if (d.spell && d.spell.endsWith(':level')) { render(); return; }
  if (d.spell && d.spell.endsWith(':name')) {
    const title = el.closest('.spell-entry')?.querySelector('.spell-entry-head strong');
    if (title) title.textContent = el.value || 'Magia sem nome';
  }
  if (d.field === 'name') document.querySelector('h1').textContent = sheet.name || 'Ficha de personagem';
  if (el.type === 'number' || el.tagName === 'SELECT' || el.type === 'checkbox') {
    setTimeout(() => {
      if (!document.activeElement?.matches('input, select, textarea')) render();
    }, 120);
  }
});
function updateAttackDraft(el) {
  const key = el.dataset.draft;
  if (!key || !attackDraft) return;
  attackDraft[key] = el.type === 'checkbox' ? el.checked : el.type === 'number' ? Number(el.value) : el.value;
}
app.addEventListener('input', e => updateAttackDraft(e.target));
app.addEventListener('click', async e => {
  const b = e.target.closest('[data-action]');
  if (!b) return;
  const action = b.dataset.action, id = b.dataset.id;
  try {
    switch (action) {
      case 'start-encounter': await startEncounter(); return;
      case 'next-turn': await nextTurn(); return;
      case 'end-encounter':
        if (playerRole === 'GM' && confirm('Encerrar o combate?')) {
          await saveEncounter(null); await recordEvent('Fim de combate','Combate encerrado.'); render();
        }
        return;
      case 'move-turn': {
        const e = encounterData(), i = Number(id);
        if (playerRole !== 'GM' || !e || !Number.isInteger(i) || i < 1 || i >= e.order.length) return;
        const order = [...e.order];
        [order[i-1],order[i]] = [order[i],order[i-1]];
        const current = e.order[e.index].id;
        await saveEncounter({...e,order,index:order.findIndex(p => p.id === current)}); render(); return;
      }
      case 'toggle-condition': {
        const condition = conditions.find(c => c[0] === id);
        if (!condition) return;
        const active = sheet.conditions.includes(id);
        const values = active ? sheet.conditions.filter(c => c !== id) : [...sheet.conditions,id];
        const ends = !active && ['incapacitated','paralyzed','petrified','stunned','unconscious'].includes(id);
        await changeEncounterState({conditions:values,...(ends ? {concentration:''} : {})});
        await recordEvent('Condição',condition[1] + (active ? ' removida' : ' aplicada')); return;
      }
      case 'toggle-action':
        if (!actionKinds.some(a => a[0] === id)) return;
        await changeEncounterState({actions:{...sheet.actions,[id]:!sheet.actions[id]}}); return;
      case 'reset-actions':
        await changeEncounterState({actions:{}}); return;
      case 'end-concentration':
        await changeEncounterState({concentration:''}); await recordEvent('Concentração','Encerrada'); return;
      case 'save-template': {
        if (templates.length >= 50) { toast('Limite de 50 modelos locais atingido.'); return; }
        const name = prompt('Nome do modelo',sheet.name)?.trim().slice(0,150);
        if (!name) return;
        const next = [...templates,{name,sheet:normalizeSheet(sheet)}];
        localStorage.setItem(templateKey,JSON.stringify(next)); templates = next; render(); toast('Modelo guardado neste navegador.'); return;
      }
      case 'use-template': {
        const template = templates[Number(id)];
        if (!template || !confirm('Abrir este modelo como ficha local?')) return;
        await pendingVitals;
        if (!canLeaveToken()) return;
        linkedTokenId = null; linkedRevision = null; tokenDirty = false;
        sheet = normalizeSheet(template.sheet); attackDraft = null; attackIndex = null;
        save(); render(); toast('Modelo aberto como ficha local.'); return;
      }
      case 'delete-template': {
        if (!templates[Number(id)] || !confirm('Remover este modelo local?')) return;
        const next = templates.filter((_,i) => i !== Number(id));
        localStorage.setItem(templateKey,JSON.stringify(next)); templates = next; render(); return;
      }
      case 'roll-pending-damage': await rollPendingDamage(id); return;
      case 'discard-pending-damage': {
        const entry = pendingDamage.find(p => p.id === id);
        if (!entry || ['applying','checking'].includes(entry.status)) return;
        pendingDamage = pendingDamage.filter(p => p.id !== id);
        persistDamage(); render(); return;
      }
      case 'edit-name': {
        const dialog = document.querySelector('#name-dialog');
        const input = document.querySelector('#character-name');
        input.value = sheet.name || '';
        input.setCustomValidity('');
        document.querySelector('#name-hint').textContent = linkedTokenId
          ? 'Depois, clique em Salvar no token para compartilhar a alteração.'
          : 'O nome será salvo nesta ficha.';
        dialog.showModal(); input.focus(); input.select(); return;
      }
      case 'open-token': await openToken(id); return;
      case 'link-token': await writeToken(id,true); return;
      case 'save-token': await writeToken(linkedTokenId); return;
      case 'reload-token': await openToken(linkedTokenId,true); return;
      case 'local-sheet':
        await pendingVitals;
        if (!canLeaveToken()) return;
        linkedTokenId = null; linkedRevision = null; tokenDirty = false;
        sheet = localSheet(); attackDraft = null; attackIndex = null; render(); return;
      case 'tab': tab = id; render(); return;
      case 'initiative': await d20('Iniciativa',mod(sheet.abilities.dex)+sheet.initiativeBonus); break;
      case 'ability': await d20(abilities.find(a => a[0] === id)[1],mod(sheet.abilities[id])); break;
      case 'save': await d20('Salvaguarda de '+abilities.find(a => a[0] === id)[1],mod(sheet.abilities[id])+(sheet.saves[id] ? proficiency(sheet.level) : 0)); break;
      case 'skill': await d20(skills.find(s => s[0] === id)[1],skillBonus(sheet,id)); break;
      case 'health': { const f = document.querySelector('#health-form'); f.hidden = !f.hidden; return; }
      case 'hit-die': {
        if (sheet.hitDiceUsed >= sheet.hitDiceMax) { toast('Nenhum dado de vida disponível.'); return; }
        const die = rollDie(sheet.hitDie), healing = Math.max(0,die+mod(sheet.abilities.con));
        sheet.hitDiceUsed++; sheet.hp = Math.min(sheet.maxHp,sheet.hp+healing);
        if (sheet.hp > 0) { sheet.deathSuccess = 0; sheet.deathFailure = 0; }
        commit(); await record('Dado de vida',healing,`Dado ${die}, cura ${healing} PV`); return;
      }
      case 'class-slots': {
        const slots = classSlots(sheet.className,sheet.level);
        if (!slots) { toast('Classe sem tabela automática. Configure os espaços manualmente.'); return; }
        if (!confirm('Aplicar espaços de conjuração de classe única? Em multiclasse, configure manualmente.')) return;
        sheet.spellSlots = slots.map((max,i) => ({max,used:Math.min(max,sheet.spellSlots[i].used)}));
        commit(); toast('Espaços atualizados.'); return;
      }
      case 'death': {
        if (sheet.hp > 0 || sheet.deathSuccess >= 3 || sheet.deathFailure >= 3) { toast('O teste exige 0 PV e um estado de morte ainda não resolvido.'); return; }
        const r = await prepareRoll('Teste contra a morte',0);
        if (!r) return;
        if (r.die === 20) { sheet.hp = 1; sheet.deathSuccess = 0; sheet.deathFailure = 0; }
        else if (r.die === 1) sheet.deathFailure = Math.min(3,sheet.deathFailure+2);
        else if (r.total >= 10) sheet.deathSuccess++;
        else sheet.deathFailure = Math.min(3,sheet.deathFailure+1);
        const outcome = sheet.hp === 1 ? 'Recuperou 1 PV' : `Sucessos ${sheet.deathSuccess}, falhas ${sheet.deathFailure}`;
        await record('Teste contra a morte',r.total,`${r.dice.join(', ')} ${signed(r.bonus)} · ${outcome}`,r.die);
        commit(); return;
      }
      case 'rest':
        if (!confirm('Aplicar descanso longo e recuperar PV e espaços de magia?')) return;
        sheet.hp = sheet.maxHp; sheet.tempHp = 0; sheet.deathSuccess = 0; sheet.deathFailure = 0;
        sheet.hitDiceUsed = Math.max(0,sheet.hitDiceUsed-Math.max(1,Math.floor(sheet.hitDiceMax/2)));
        sheet.spellSlots.forEach(s => s.used = 0);
        await changeEncounterState({hp:sheet.hp,tempHp:0,deathSuccess:0,deathFailure:0,
          hitDiceUsed:sheet.hitDiceUsed,spellSlots:sheet.spellSlots,actions:{},concentration:''});
        await recordEvent('Descanso longo','Recursos recuperados.'); toast('Descanso longo aplicado.'); return;
      case 'add-attack':
        if (sheet.attacks.length >= 100) { toast('Limite de 100 ataques atingido.'); return; }
        attackIndex = null; attackDraft = {name:'',ability:'str',proficient:true,bonus:0,damage:'1d6',damageBonus:0}; render(); return;
      case 'edit-attack': attackIndex = +id; attackDraft = {...sheet.attacks[attackIndex]}; render(); return;
      case 'cancel-attack': attackDraft = null; attackIndex = null; render(); return;
      case 'add-damage-die': {
        const input = app.querySelector('[data-draft="damage"]');
        if (!input || !attackDraft) return;
        const value = input.value.trim();
        const next = value ? value + '+1d6' : '1d6';
        parseDiceFormula(next);
        input.value = next; attackDraft.damage = next;
        input.focus(); input.setSelectionRange(next.length - 3,next.length);
        return;
      }
      case 'remove-attack':
        if (!confirm('Remover este ataque salvo?')) return;
        sheet.attacks.splice(+id,1); attackDraft = null; attackIndex = null; commit(); return;
      case 'attack': await targetedAttack({...sheet.attacks[id]}); break;
      case 'damage': {
        const a = sheet.attacks[id];
        const r = rollFormula(a.damage);
        const total = r.total + a.damageBonus;
        await record('Dano · '+a.name,total,r.dice.join(', ')+' '+signed(parseDiceFormula(a.damage).modifier + a.damageBonus)); break;
      }
      case 'spell-attack': await d20('Ataque mágico',proficiency(sheet.level)+mod(sheet.abilities[sheet.spellAbility])); break;
      case 'add-spell': {
        if (sheet.spells.length >= 300) { toast('Limite de 300 magias atingido.'); return; }
        const level = Math.trunc(clamp(id,0,9));
        const index = sheet.spells.length;
        sheet.spells.push({name:'Nova magia',level,notes:''}); commit();
        const details = app.querySelector(`[data-section="spell-${index}"]`);
        if (details) { details.open = true; const input = details.querySelector('input'); input.focus(); input.select(); }
        return;
      }
      case 'remove-spell': sheet.spells.splice(+id,1); commit(); return;
      case 'cast': {
        const s = sheet.spells[id];
        if (!s) return;
        const slots = sheet.spellSlots.map(slot => ({...slot}));
        if (s.level > 0) {
          const level = Number(app.querySelector(`[data-cast-slot="${id}"]`)?.value);
          const slot = slots[level-1];
          if (level < s.level || !slot || slot.used >= slot.max) { toast('Sem espaço disponível.'); return; }
          slot.used++;
        }
        if (s.concentration && sheet.concentration && !confirm('Substituir a concentração atual?')) return;
        if (s.action && sheet.actions[s.action] && !confirm('Esta ação já foi usada. Continuar?')) return;
        await changeEncounterState({spellSlots:slots,actions:{...sheet.actions,...(s.action ? {[s.action]:true} : {})},
          concentration:s.concentration ? s.name : sheet.concentration});
        await recordEvent('Magia',s.name + (s.concentration ? ' · concentração' : ''));
        toast(s.name+' conjurada.'); return;
      }
      case 'import': document.querySelector('#import-file').click(); return;
      case 'export': {
        const blob = new Blob([JSON.stringify(sheet,null,2)],{type:'application/json'});
        const url = URL.createObjectURL(blob), a = document.createElement('a');
        a.href = url; a.download = 'ficha-dnd2024.json'; a.click(); setTimeout(() => URL.revokeObjectURL(url),1000); return;
      }
    }
  } catch (err) { toast(err.message || 'Não foi possível concluir a ação.'); }
});
app.addEventListener('toggle', e => {
  if (e.target.dataset.section === 'chat' && e.target.open) refreshChat();
}, true);
app.addEventListener('submit', async e => {
  e.preventDefault();
  if (e.target.id === 'attack-form' && attackDraft) {
    const a = {...attackDraft, name: attackDraft.name.trim(), damage: attackDraft.damage.trim()};
    if (!a.name) { toast('Informe o nome do ataque.'); return; }
    try { parseDiceFormula(a.damage); }
    catch (err) { toast(err.message); return; }
    if (attackIndex === null) sheet.attacks.push(a);
    else sheet.attacks[attackIndex] = a;
    attackDraft = null; attackIndex = null; commit(); toast('Ataque salvo nesta ficha.'); return;
  }
  if (e.target.id === 'class-form') {
    const name = new FormData(e.target).get('className'), preset = classPresets[name];
    if (!preset || !confirm('Aplicar classe inicial? As salvaguardas atuais serão substituídas.')) return;
    sheet.className = name;
    sheet.saves = Object.fromEntries(abilities.map(([id]) => [id,preset.saves.includes(id)]));
    sheet.hitDie = preset.die;
    sheet.hitDiceMax = sheet.level;
    if (preset.magic) sheet.spellAbility = preset.magic;
    commit(); toast('Classe configurada.'); return;
  }
  if (e.target.id === 'formula-form') {
    try {
      const formula = new FormData(e.target).get('formula');
      const r = rollFormula(formula);
      const natural = /^\s*1d20(?:\s*[+-]\s*\d+)?\s*$/i.test(formula) ? r.dice[0] : null;
      await record(formula,r.total,r.dice.join(', '),natural); render(); refreshChat(); toast('Rolagem registrada.');
    } catch (err) { toast(err.message); }
  }
  if (e.target.id === 'health-form') {
    const n = Math.trunc(clamp(new FormData(e.target).get('amount'),1,9999));
    try {
      if (e.submitter?.value === 'damage') {
        const result = applyDamageDetailed(sheet,n);
        await changeEncounterState({hp:result.sheet.hp,tempHp:result.sheet.tempHp,concentration:result.sheet.concentration});
        await logConcentration(result.concentration);
        await recordEvent('Dano recebido',n+' PV de dano');
      } else {
        const hp = Math.min(sheet.maxHp,sheet.hp+n);
        await changeEncounterState({hp,...(hp > 0 ? {deathSuccess:0,deathFailure:0} : {})});
        await recordEvent('Cura',n+' PV de cura');
      }
      toast('Pontos de vida atualizados.');
    } catch (err) { toast(err.message || 'Não foi possível atualizar os PV.'); }
  }
});
render();
document.querySelector('#cancel-name').addEventListener('click', () => document.querySelector('#name-dialog').close());
document.querySelector('#character-name').addEventListener('input', e => e.target.setCustomValidity(''));
document.querySelector('#name-form').addEventListener('submit', e => {
  e.preventDefault();
  const input = document.querySelector('#character-name');
  const name = input.value.trim();
  if (!name) { input.setCustomValidity('Informe um nome.'); input.reportValidity(); return; }
  sheet.name = name;
  save();
  document.querySelector('#name-dialog').close();
  render();
  toast(linkedTokenId ? 'Nome alterado. Salve no token para compartilhar.' : 'Nome atualizado.');
});
if (OBR.isAvailable) OBR.onReady(async () => {
  connected = true;
  loadDamageQueue();
  try { playerRole = await OBR.player.getRole(); } catch { /* Papel indisponível. */ }
  OBR.player.onChange(player => {
    selectedTokenId = player.selection?.length === 1 ? player.selection[0] : null;
    refreshTokenBar();
  });
  OBR.scene.items.onChange(items => {
    updateTokenList(items);
    const data = tokenSheet(characterTokens.find(t => t.id === linkedTokenId));
    if (data && data.revision !== linkedRevision && !tokenDirty &&
        !document.activeElement?.matches('input, select, textarea')) {
      sheet = data.sheet; linkedRevision = data.revision;
      lastVitals = JSON.stringify(vitals(sheet));
      attackDraft = null; attackIndex = null; render();
    }
  });
  OBR.scene.onReadyChange(async ready => {
    sceneReady = ready;
    if (!ready) {
      linkedTokenId = null; linkedRevision = null; tokenDirty = false;
      characterTokens = []; selectedTokenId = null; sheet = localSheet();
      attackDraft = null; attackIndex = null; render();
    } else { await refreshTokens(); refreshTokenBar(); }
  });
  try { sceneReady = await OBR.scene.isReady(); if (sceneReady) await refreshTokens(); }
  catch { toast('Não foi possível carregar a cena.'); }
  localChatKey += '/' + OBR.room.id;
  loadLocalChat();
  OBR.room.onMetadataChange(metadata => { roomMetadata = metadata; refreshChat(); refreshEncounter(); refreshHistory(); });
  try {
    const [metadata,name] = await Promise.all([OBR.room.getMetadata(),OBR.player.getName()]);
    roomMetadata = metadata;
    playerName = name || '';
  } catch { toast('Não foi possível carregar o histórico da sala.'); }
  render();
  refreshChat();
});

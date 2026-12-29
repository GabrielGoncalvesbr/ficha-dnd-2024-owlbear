import OBR, { buildShape, buildText } from '@owlbear-rodeo/sdk';
import { isCharacterToken, tokenSheet, tokenDisplay } from './tokens.js';
import { vitalLayout } from './vital-layout.js';
import { conditions } from './encounter.js';

const MARK = 'br.ficha-dnd2024/local-vitals';

function indicators(token, sheet, bounds, role) {
  const parts = tokenDisplay(token) === 'off' ? [] : vitalLayout(bounds,sheet,tokenDisplay(token) !== 'bar' || role === 'GM');
  const active = conditions.filter(([id]) => sheet.conditions.includes(id));
  const w = Math.max(20,Math.min(bounds.width,bounds.height)), size = w * .19;
  active.forEach(([id,,short],i) => {
    const row = Math.floor(i/5), count = Math.min(5,active.length-row*5);
    const x = bounds.center.x + ((i%5)-(count-1)/2)*size*1.12;
    const y = bounds.min.y - size * (.65 + row*1.12);
    parts.push({id:'condition-'+id,type:'CIRCLE',x,y,width:size,height:size,fill:'#684a80',stroke:'#d5bdec',strokeWidth:size*.07});
    parts.push({id:'condition-text-'+id,type:'TEXT',x:x-size/2,y:y-size/2,width:size,height:size,size:size*.43,value:short});
  });
  return parts.map((part,index) => {
    const builder = part.type === 'TEXT'
      ? buildText().plainText(part.value).textType('PLAIN').width(part.width)
        .height(part.height).fontSize(part.size).fontWeight(700).lineHeight(1)
        .fillColor('#ffffff').textAlign('CENTER').textAlignVertical('MIDDLE')
      : buildShape().shapeType(part.type).width(part.width).height(part.height)
        .fillColor(part.fill === 'transparent' ? '#000000' : part.fill)
        .fillOpacity(part.fill === 'transparent' ? 0 : 1)
        .strokeColor(part.stroke || '#000000').strokeOpacity(part.stroke ? 1 : 0)
        .strokeWidth(part.strokeWidth || 0);
    return builder.name('Indicador de ficha')
      .metadata({ [MARK]: token.id + '/' + part.id })
      .position({x:part.x,y:part.y}).attachedTo(token.id).layer('ATTACHMENT')
      .disableAttachmentBehavior(['ROTATION','SCALE'])
      .disableHit(true).locked(true).disableAutoZIndex(true).zIndex(10000 + index).build();
  });
}

export function startTokenVitals(role) {
  const shown = new Map();
  let ready = false, running = false, requested = false, timer, generation = 0;
  async function clear() {
    const local = await OBR.scene.local.getItems(item => Boolean(item.metadata?.[MARK]));
    if (local.length) await OBR.scene.local.deleteItems(local.map(item => item.id));
    shown.clear();
  }
  async function reconcile() {
    if (running || !ready) { requested = true; return; }
    running = true;
    const current = generation;
    try {
      do {
        requested = false;
        const items = await OBR.scene.items.getItems();
        if (!ready || current !== generation) break;
        const tokens = items.filter(t => isCharacterToken(t) && t.visible && tokenSheet(t) &&
          (tokenDisplay(t) !== 'off' || tokenSheet(t).sheet.conditions.length));
        const ids = new Set(tokens.map(t => t.id));
        for (const [id, old] of shown) {
          if (!ids.has(id)) {
            await OBR.scene.local.deleteItems(old.ids);
            shown.delete(id);
          }
        }
        for (const token of tokens) {
          if (!ready || current !== generation) break;
          const data = tokenSheet(token);
          const signature = JSON.stringify([data.revision,tokenDisplay(token),token.scale,token.rotation]);
          const old = shown.get(token.id);
          if (old?.signature === signature) continue;
          const bounds = await OBR.scene.items.getItemBounds([token.id]);
          if (!ready || current !== generation || !bounds.width || !bounds.height) break;
          const next = indicators(token,data.sheet,bounds,role);
          if (!next.length) continue;
          if (old) await OBR.scene.local.deleteItems(old.ids);
          await OBR.scene.local.addItems(next);
          shown.set(token.id,{signature,ids:next.map(i => i.id)});
        }
      } while (requested && ready && current === generation);
    } catch { /* Uma próxima mudança tentará novamente. */ }
    finally {
      running = false;
      if (requested && ready) schedule();
    }
  }
  function schedule() {
    requested = true;
    clearTimeout(timer);
    timer = setTimeout(() => void reconcile(),150);
  }
  async function setReady(value) {
    ready = value; generation++;
    if (!value) { clearTimeout(timer); shown.clear(); return; }
    try { await clear(); } catch { /* A cena pode ter sido fechada. */ }
    schedule();
  }
  OBR.scene.items.onChange(schedule);
  OBR.scene.onReadyChange(value => void setReady(value));
  void OBR.scene.isReady().then(setReady).catch(() => {});
}

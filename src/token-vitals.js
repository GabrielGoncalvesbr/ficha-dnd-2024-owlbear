import OBR, { buildShape, buildText } from '@owlbear-rodeo/sdk';
import { isCharacterToken, tokenSheet, tokenDisplay, vitalRatio, vitalColor } from './tokens.js';

const MARK = 'br.ficha-dnd2024/local-vitals';

function indicators(token, sheet, bounds, role) {
  const w = Math.max(20, Math.min(bounds.width, bounds.height));
  const cx = bounds.center.x;
  const top = bounds.max.y + w * .03;
  const width = w * 1.12, height = w * .32;
  const base = (builder, part, position, z) => builder
    .name('Indicador de ficha')
    .metadata({ [MARK]: token.id + '/' + part })
    .position(position).attachedTo(token.id).layer('ATTACHMENT')
    .disableAttachmentBehavior(['ROTATION','SCALE'])
    .disableHit(true).locked(true).zIndex(z);
  const rectangle = (part, x, y, rw, rh, color, z) => base(buildShape()
    .shapeType('RECTANGLE').width(rw).height(rh)
    .fillColor(color).fillOpacity(1).strokeOpacity(0).strokeWidth(0),
    part, {x,y}, z).build();
  const ratio = vitalRatio(sheet);
  const barWidth = width * .86;
  const barY = top + height * .78;
  const left = cx - barWidth / 2;
  const label = tokenDisplay(token) === 'bar' && role !== 'GM'
    ? 'PV · CA ' + sheet.ac
    : sheet.hp + '/' + sheet.maxHp + ' PV' + (sheet.tempHp ? ' +' + sheet.tempHp : '') + ' · CA ' + sheet.ac;
  const items = [
    rectangle('base',cx,top + height / 2,width,height,'#22252b',10000),
    rectangle('track',cx,barY,barWidth,w * .045,'#555960',10001),
    base(buildText().plainText(label).textType('PLAIN').width(width * .96)
      .height(height * .62).fontSize(w * .135).fontWeight(700)
      .fillColor('#ffffff').textAlign('CENTER').textAlignVertical('MIDDLE'),
      'label',{x:cx - width * .48,y:top + height * .03},10003).build()
  ];
  if (ratio > 0) items.push(rectangle('fill',left + barWidth * ratio / 2,barY,
    barWidth * ratio,w * .045,vitalColor(ratio),10002));
  return items;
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
        const tokens = items.filter(t => isCharacterToken(t) && t.visible && tokenSheet(t) && tokenDisplay(t) !== 'off');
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

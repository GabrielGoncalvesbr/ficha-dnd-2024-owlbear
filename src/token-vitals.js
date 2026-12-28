import OBR, { buildShape, buildText } from '@owlbear-rodeo/sdk';
import { isCharacterToken, tokenSheet, tokenDisplay, vitalRatio } from './tokens.js';

const MARK = 'br.ficha-dnd2024/local-vitals';

function indicators(token, sheet, bounds, role) {
  const w = Math.max(20, Math.min(bounds.width, bounds.height));
  const cx = bounds.center.x;
  const barWidth = w * .88, barHeight = w * .17;
  const barX = cx - w * .045, barY = bounds.max.y - w * .055;
  const badgeSize = w * .23;
  const badgeX = bounds.max.x - w * .10, badgeY = barY - w * .16;
  const base = (builder, part, position, z) => builder
    .name('Indicador de ficha')
    .metadata({ [MARK]: token.id + '/' + part })
    .position(position).attachedTo(token.id).layer('ATTACHMENT')
    .disableAttachmentBehavior(['ROTATION','SCALE'])
    .disableHit(true).locked(true).disableAutoZIndex(true).zIndex(z);
  // A posição das formas corresponde ao canto superior esquerdo.
  const shape = (part, type, x, y, width, height, color, z, opacity = 1) => base(buildShape()
    .shapeType(type).width(width).height(height)
    .fillColor(color).fillOpacity(opacity).strokeOpacity(0).strokeWidth(0),
    part, {x,y}, z).build();
  const capsule = (part, x, y, width, height, color, z, opacity = 1) => {
    if (width <= 0) return [];
    const h = Math.min(width,height), top = y - h / 2, left = x - width / 2;
    if (width <= height) return [shape(part,'CIRCLE',left,top,h,h,color,z,opacity)];
    return [
      shape(part + '-mid','RECTANGLE',left + h / 2,top,width - h,h,color,z,opacity),
      shape(part + '-left','CIRCLE',left,top,h,h,color,z,opacity),
      shape(part + '-right','CIRCLE',left + width - h,top,h,h,color,z,opacity)
    ];
  };
  const label = (part, value, x, y, width, height, size, z) => base(buildText()
    .plainText(value).textType('PLAIN').width(width).height(height)
    .fontSize(size).fontWeight(700).lineHeight(1).fillColor('#ffffff')
    .textAlign('CENTER').textAlignVertical('MIDDLE'), part, {x,y}, z).build();
  const ratio = vitalRatio(sheet);
  const left = barX - barWidth / 2, fillWidth = barWidth * ratio;
  const hpLabel = tokenDisplay(token) === 'bar' && role !== 'GM'
    ? 'PV' : sheet.hp + '/' + sheet.maxHp + (sheet.tempHp ? ' +' + sheet.tempHp : '');
  const ring = Math.abs(bounds.width - bounds.height) / w < .15
    ? [base(buildShape().shapeType('CIRCLE').width(w).height(w)
      .fillOpacity(0).strokeColor('#c72e3b').strokeOpacity(1).strokeWidth(w * .025),
      'ring',{x:cx - w / 2,y:bounds.center.y - w / 2},9999).build()]
    : [];
  return [
    ...ring,
    ...capsule('track',barX,barY,barWidth,barHeight,'#352b32',10000,.88),
    ...capsule('fill',left + fillWidth / 2,barY,fillWidth,barHeight,'#d63d49',10001),
    label('hp',hpLabel,left,barY - barHeight / 2,barWidth,barHeight,w * .125,10002),
    shape('badge-border','CIRCLE',badgeX - badgeSize / 2,badgeY - badgeSize / 2,
      badgeSize,badgeSize,'#a6c8ff',10003),
    shape('badge','CIRCLE',badgeX - badgeSize * .45,badgeY - badgeSize * .45,
      badgeSize * .9,badgeSize * .9,'#3266a8',10004),
    label('ac',String(sheet.ac),badgeX - badgeSize / 2,badgeY - badgeSize / 2,
      badgeSize,badgeSize,w * .125,10005)
  ];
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

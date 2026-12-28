import { vitalRatio } from './tokens.js';

// Círculos usam o centro como posição. Retângulos e textos usam o canto superior esquerdo.
export function vitalLayout(bounds, sheet, showNumbers = true) {
  const w = Math.max(20, Math.min(bounds.width, bounds.height));
  const cx = bounds.center.x, cy = bounds.center.y;
  const barWidth = w * .86, barHeight = w * .15;
  const barX = cx - w * .035, barY = bounds.max.y - w * .035;
  const badgeX = bounds.max.x - w * .105, badgeY = barY - w * .155;
  const badgeSize = w * .22;
  const left = barX - barWidth / 2, top = barY - barHeight / 2;
  const ratio = vitalRatio(sheet);
  const parts = [];
  const circle = (id,x,y,diameter,fill,extra = {}) =>
    parts.push({id,type:'CIRCLE',x,y,width:diameter,height:diameter,fill,...extra});
  const rect = (id,x,y,width,height,fill) =>
    parts.push({id,type:'RECTANGLE',x,y,width,height,fill});
  const capsule = (id,x,y,width,height,fill) => {
    if (width <= 0) return;
    const diameter = Math.min(width,height);
    if (width <= height) { circle(id,x + width / 2,y + height / 2,diameter,fill); return; }
    rect(id + '-middle',x + diameter / 2,y,width - diameter,height,fill);
    circle(id + '-left',x + diameter / 2,y + height / 2,diameter,fill);
    circle(id + '-right',x + width - diameter / 2,y + height / 2,diameter,fill);
  };
  const text = (id,value,x,y,width,height,size) =>
    parts.push({id,type:'TEXT',value,x,y,width,height,size});
  if (Math.abs(bounds.width - bounds.height) / w < .15) {
    circle('ring-shadow',cx,cy,w,'transparent',{stroke:'#74121a',strokeWidth:w * .052});
    circle('ring',cx,cy,w,'transparent',{stroke:'#e73743',strokeWidth:w * .032});
  }
  capsule('track',left,top,barWidth,barHeight,'#514c52');
  capsule('fill',left,top,barWidth * ratio,barHeight,'#d63d49');
  const hpLabel = showNumbers ? sheet.hp + '/' + sheet.maxHp + (sheet.tempHp ? ' +' + sheet.tempHp : '') : 'PV';
  text('hp',hpLabel,left,top,barWidth,barHeight,
    Math.min(w * .14,barHeight * .92,barWidth / (Math.max(1,hpLabel.length) * .62)));
  circle('badge-border',badgeX,badgeY,badgeSize,'#a6c8ff');
  circle('badge',badgeX,badgeY,badgeSize * .86,'#3266a8');
  text('ac',String(sheet.ac),badgeX - badgeSize / 2,badgeY - badgeSize / 2,
    badgeSize,badgeSize,w * .135);
  return parts;
}

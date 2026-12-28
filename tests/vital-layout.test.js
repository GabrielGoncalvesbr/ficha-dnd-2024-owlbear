import test from 'node:test';
import assert from 'node:assert/strict';
import { vitalLayout } from '../src/vital-layout.js';

const bounds = {width:100,height:100,center:{x:150,y:250},min:{x:100,y:200},max:{x:200,y:300}};
const sheet = {hp:20,maxHp:50,tempHp:0,ac:19};
const part = (parts,id) => parts.find(p => p.id === id);
const near = (a,b) => assert.ok(Math.abs(a-b) < 1e-8, a + ' != ' + b);

test('1 · contorno centrado no token', () => {
  const ring = part(vitalLayout(bounds,sheet),'ring');
  near(ring.x,150); near(ring.y,250); near(ring.width,100);
});
test('2 · pontas arredondadas coincidem com o retângulo', () => {
  const parts = vitalLayout(bounds,sheet);
  const mid = part(parts,'track-middle'), left = part(parts,'track-left'), right = part(parts,'track-right');
  near(mid.x,left.x);
  near(mid.x + mid.width,right.x);
  near(mid.y + mid.height / 2,left.y);
});
test('3 · selo e número de CA compartilham o centro', () => {
  const parts = vitalLayout(bounds,sheet), badge = part(parts,'badge'), label = part(parts,'ac');
  near(label.x + label.width / 2,badge.x);
  near(label.y + label.height / 2,badge.y);
  assert.equal(label.value,'19');
});
test('4 · barra e texto acompanham a base do token', () => {
  const parts = vitalLayout(bounds,sheet), label = part(parts,'hp');
  assert.ok(label.y > bounds.center.y && label.y < bounds.max.y);
  near(label.x + label.width / 2,bounds.center.x - 3.5);
  assert.equal(label.value,'20/50');
});
test('5 · vida vazia, cheia e modo sem números', () => {
  assert.equal(vitalLayout(bounds,{...sheet,hp:0}).some(p => p.id.startsWith('fill')),false);
  const full = vitalLayout(bounds,{...sheet,hp:50},false);
  near(part(full,'fill-middle').width,part(full,'track-middle').width);
  assert.equal(part(full,'hp').value,'PV');
});

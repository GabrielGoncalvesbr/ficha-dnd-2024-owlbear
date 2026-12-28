import OBR from '@owlbear-rodeo/sdk';
import { tokenImageUrl } from './tokens.js';
import { startTokenVitals } from './token-vitals.js';

const CARD_ID = 'br.ficha-dnd2024/roll-card';
const queue = [];
let showing = false;
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

async function showNext() {
  if (showing) return;
  showing = true;
  try {
    while (queue.length) {
      const data = queue.shift();
      const roll = data.roll || {};
      let portrait = '';
      if (typeof roll.tokenId === 'string') {
        try {
          const [token] = await OBR.scene.items.getItems([roll.tokenId]);
          portrait = tokenImageUrl(token);
        } catch { /* O cartão funciona sem retrato. */ }
      }
      const card = {
        name: String(roll.name || 'Personagem').slice(0,150),
        player: String(roll.player || '').slice(0,100),
        label: String(roll.label || data.message || 'Rolagem').slice(0,180),
        total: Number.isFinite(roll.total) ? roll.total : null,
        detail: String(roll.detail || '').slice(0,500),
        natural: data.natural,
        portrait
      };
      const url = new URL('./roll-card.html', window.location.href);
      url.hash = encodeURIComponent(JSON.stringify(card));
      try {
        await OBR.popover.open({
          id: CARD_ID, url: url.href, width: 320, height: 164,
          anchorReference: 'POSITION', anchorPosition: { left: 20, top: 82 },
          anchorOrigin: { horizontal: 'LEFT', vertical: 'TOP' },
          transformOrigin: { horizontal: 'LEFT', vertical: 'TOP' },
          hidePaper: true, disableClickAway: true
        });
        await wait(4500);
      } catch { /* A próxima rolagem ainda poderá ser exibida. */ }
      finally { try { await OBR.popover.close(CARD_ID); } catch { /* Já fechado. */ } }
    }
  } finally { showing = false; }
}

if (OBR.isAvailable) OBR.onReady(() => {
  void OBR.player.getRole().then(startTokenVitals).catch(() => startTokenVitals('PLAYER'));
  OBR.broadcast.onMessage('br.ficha-dnd2024/roll', ({data}) => {
    if (!data || (typeof data.message !== 'string' && !data.roll)) return;
    if (queue.length >= 5) queue.shift();
    queue.push(data);
    void showNext();
  });
});

import { chatIdentity, rollColor } from './chat.js';
import './roll-card.css';

let data = {};
try { data = JSON.parse(decodeURIComponent(location.hash.slice(1))); } catch { /* Cartão vazio. */ }
const put = (id, value) => { document.getElementById(id).textContent = value; };
const identity = chatIdentity(data.name);
put('initials', identity.initials);
put('name', data.name || 'Personagem');
put('player', data.player ? 'Jogador: ' + data.player : 'Rolagem');
put('label', data.label || 'Rolagem');
put('detail', data.detail ? 'Dados: ' + data.detail : '');
put('total', Number.isFinite(data.total) ? String(data.total) : '');
document.getElementById('result').hidden = !Number.isFinite(data.total);
const color = rollColor(data.natural);
document.getElementById('card').classList.add(color || 'normal');
if (color) {
  put('badge', data.natural === 1 ? '1 natural' : '20 natural');
  document.getElementById('badge').hidden = false;
}
if (typeof data.portrait === 'string' && /^https?:\/\//i.test(data.portrait)) {
  const img = document.getElementById('portrait');
  img.onload = () => { img.hidden = false; };
  img.onerror = () => { img.hidden = true; };
  img.src = data.portrait;
}

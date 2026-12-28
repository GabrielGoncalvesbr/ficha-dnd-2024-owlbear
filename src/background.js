import OBR from '@owlbear-rodeo/sdk';

if (OBR.isAvailable) OBR.onReady(() => {
  OBR.broadcast.onMessage('br.ficha-dnd2024/roll', ({data}) => {
    if (!data || typeof data.message !== 'string') return;
    const variant = data.natural === 1 ? 'ERROR' : data.natural === 20 ? 'SUCCESS' : 'INFO';
    OBR.notification.show(data.message.slice(0, 240), variant);
  });
});

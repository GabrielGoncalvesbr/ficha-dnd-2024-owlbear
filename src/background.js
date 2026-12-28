import OBR from '@owlbear-rodeo/sdk';

if (OBR.isAvailable) OBR.onReady(() => {
  OBR.broadcast.onMessage('br.ficha-dnd2024/roll', ({data}) => {
    if (!data || typeof data.message !== 'string') return;
    OBR.notification.show(data.message.slice(0, 240), 'INFO');
  });
});

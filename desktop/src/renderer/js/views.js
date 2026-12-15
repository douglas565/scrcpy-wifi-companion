import { $, setText } from './dom.js';
import { formatVersion } from './format.js';

/** Render mínimo do esqueleto F1 (a UI completa dos 4 estados entra na F3). */
export function renderBootstrap(data) {
  const root = $('#app');
  if (root) root.dataset.state = 'DESCONECTADO';
  setText($('#statusPill'), 'Desconectado · procurando na rede…');
  setText($('#heroBody'), 'Esqueleto F1 — o assistente de conexão completo entra na F3.');
  setText($('#footer'), formatVersion(data && data.versions));
}

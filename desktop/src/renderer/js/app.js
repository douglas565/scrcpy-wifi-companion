import { renderBootstrap } from './views.js';
import { setText } from './dom.js';

async function init() {
  const api = window.companion;
  if (!api) {
    setText(document.querySelector('#heroBody'), 'Ponte do aplicativo indisponível.');
    return;
  }
  try {
    const data = await api.bootstrap();
    renderBootstrap(data);
  } catch (err) {
    setText(document.querySelector('#heroBody'), 'Não foi possível carregar o aplicativo.');
  }
}

init();

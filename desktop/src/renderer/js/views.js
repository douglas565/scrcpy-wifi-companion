import { $, setText, show, setDisabled } from './dom.js';
import {
  formatVersion,
  formatSettingsVersions,
  displayModel,
  formatDeviceMeta,
  formatLogLine,
  audioBadgeText,
} from './format.js';

const ILLUSTRATIONS = {
  DESCONECTADO: 'assets/estado-desconectado.svg',
  DESCOBERTO: 'assets/estado-pareando.svg',
  PAREANDO: 'assets/estado-pareando.svg',
  CONECTADO: 'assets/estado-transmitindo.svg',
  TRANSMITINDO: 'assets/estado-transmitindo.svg',
  RECONEXIONANDO: 'assets/estado-pareando.svg',
  ERRO: 'assets/estado-erro.svg',
};

export function applyTheme(theme) {
  const root = document.documentElement;
  if (theme === 'light' || theme === 'dark') root.dataset.theme = theme;
  else delete root.dataset.theme;
}

export function renderFooter(versions) {
  setText($('#footer'), formatVersion(versions));
  setText($('#aboutVersions'), formatSettingsVersions(versions));
}

export function renderLogs(logs) {
  const panel = $('#logPanel');
  if (!panel) return;
  if (!logs || logs.length === 0) {
    setText(panel, 'Nada por aqui ainda. Os eventos da conexão aparecem aqui.');
    return;
  }
  setText(panel, logs.map(formatLogLine).join('\n'));
  panel.scrollTop = panel.scrollHeight;
}

export function renderError(error, snapshot) {
  const card = $('#errorCard');
  if (!error) {
    show(card, false);
    return;
  }
  show(card, true);
  setText($('#errorHint'), error.hint || error.detail || '');
  setText(
    $('#techCode'),
    `Código: ${error.code} · ${snapshot && snapshot.since ? new Date(snapshot.since).toLocaleString('pt-BR') : ''}`,
  );
}

export function renderState(snapshot, ui = {}) {
  const snap = snapshot || { state: 'DESCONECTADO', discovery: {}, warnings: [], companion: {} };
  const state = snap.state || 'DESCONECTADO';
  const app = $('#app');
  if (app) app.dataset.state = state;

  const ill = $('#stateIllustration');
  if (ill) ill.src = ILLUSTRATIONS[state] || ILLUSTRATIONS.DESCONECTADO;

  const pairingVisible = state === 'PAREANDO' || (state === 'DESCOBERTO' && Boolean(ui.localPairing));

  const statusTexts = {
    DESCONECTADO: 'Desconectado · toque em “Procurar celular”',
    DESCOBERTO: 'Celular encontrado na rede',
    PAREANDO: 'Digite o código de 6 números',
    CONECTADO: 'Conectado',
    TRANSMITINDO: 'Transmitindo',
    RECONEXIONANDO: 'Reconectando…',
    ERRO: 'Algo saiu do caminho',
  };
  const statusLabel = pairingVisible
    ? ui.pairingBusy
      ? 'Pareando…'
      : 'Digite o código de 6 números'
    : statusTexts[state] || state;
  setText($('#statusText'), statusLabel);

  const title = $('#stateTitle');
  const body = $('#stateBody');
  const discoveryHint = $('#discoveryHint');
  const discoveryCard = $('#discoveryCard');
  const pairingCard = $('#pairingCard');
  const reconnectCard = $('#reconnectCard');
  const deviceCard = $('#deviceCard');
  const companionCard = $('#companionCard');
  const logsCard = $('#logsCard');
  const audioBadge = $('#audioBadge');
  const pairEndpointLine = $('#pairEndpointLine');

  const device = snap.device || null;
  const deviceLabel = device ? displayModel(device.model) : 'celular';
  const endpoint = device ? device.endpoint || `${device.host || ''}:${device.port || ''}` : '';
  const discoveryServices = (snap.discovery && snap.discovery.services) || [];
  const pairingSvc = discoveryServices.find((s) => s.type === 'pairing');
  const discoveredEndpoint = pairingSvc ? `${pairingSvc.host}:${pairingSvc.port}` : '';

  show(discoveryCard, state === 'DESCONECTADO' || state === 'DESCOBERTO');
  if (app) app.dataset.pairing = pairingVisible ? 'true' : 'false';
  show(pairingCard, pairingVisible);
  show(reconnectCard, state === 'RECONEXIONANDO');
  show(deviceCard, Boolean(device) && ['CONECTADO', 'TRANSMITINDO', 'RECONEXIONANDO'].includes(state));
  show(companionCard, ['CONECTADO', 'TRANSMITINDO'].includes(state));
  show(logsCard, ['CONECTADO', 'TRANSMITINDO', 'RECONEXIONANDO', 'ERRO'].includes(state));
  show(audioBadge, state === 'TRANSMITINDO' && Boolean(snap.scrcpy));
  show(pairEndpointLine, (state === 'DESCOBERTO' || state === 'PAREANDO') && Boolean(discoveredEndpoint));
  setText(pairEndpointLine, discoveredEndpoint ? `Endereço de pareamento: ${discoveredEndpoint}` : '');

  if (state === 'DESCONECTADO' && !ui.localPairing) {
    setText(title, 'Vamos conectar seu celular');
    setText(body, 'Deixe o celular e o PC na mesma rede Wi-Fi. Toque em “Procurar celular” para o app encontrar o aparelho e iniciar o espelhamento com vídeo e áudio.');
    setText(discoveryHint, 'Toque em “Procurar celular” para começar.');
  } else if ((state === 'DESCOBERTO' && !ui.localPairing) || (state === 'DESCONECTADO' && ui.localPairing)) {
    setText(title, 'Celular encontrado');
    setText(body, `Encontramos ${deviceLabel} em ${discoveredEndpoint || 'um endereço na rede'}. Toque em “Parear” para digitar o código de 6 números que aparece no celular.`);
    if (!pairingVisible) setText(discoveryHint, 'Celular encontrado. Toque em “Parear” e digite o código de 6 números.');
  } else if (pairingVisible) {
    setText(title, 'Digite o código do celular');
    setText(body, 'No celular, abra Configurações → Sistema → Opções do desenvolvedor → Depuração sem fio → Parear dispositivo com código de pareamento. Digite os 6 números abaixo.');
  } else if (state === 'CONECTADO') {
    setText(title, 'Celular conectado');
    setText(body, `Tudo pronto. ${formatDeviceMeta(device)} · ${endpoint}`);
  } else if (state === 'TRANSMITINDO') {
    setText(title, 'Espelhando em tempo real');
    setText(body, 'Vídeo e áudio estão chegando do celular. Feche esta janela ou pare quando quiser.');
    setText(audioBadge, audioBadgeText(snap.scrcpy));
  } else if (state === 'RECONEXIONANDO') {
    const rec = snap.reconnect || {};
    const seconds = Math.max(0, Math.ceil((rec.nextRetryMs || 0) / 1000));
    setText(title, 'Reconectando…');
    setText(body, `A conexão caiu. Tentando de novo em ${seconds}s (tentativa ${rec.attempt || 1} de ${rec.maxAttempts || 12}).`);
    setText($('#reconnectBody'), `Tentativa ${rec.attempt || 1} de ${rec.maxAttempts || 12}.`);
  } else if (state === 'ERRO') {
    setText(title, 'Algo saiu do caminho');
    setText(body, (snap.error && snap.error.detail) || 'Ocorreu um erro.');
  }

  if (device) {
    setText($('#deviceTitle'), state === 'TRANSMITINDO' ? 'Espelhando' : 'Celular conectado');
    setText($('#deviceMeta'), formatDeviceMeta(device));
    setText($('#deviceEndpoint'), endpoint || '—');
  }

  if (snap.companion && snap.companion.installed && snap.companion.permissionGranted) {
    setText($('#companionText'), 'App companheiro instalado e com permissão.');
    setText($('#installCompanionBtn'), 'Reinstalar');
  } else {
    setText($('#companionText'), 'Instale no celular para ele religar a depuração sem fio sozinho depois de reiniciar.');
    setText($('#installCompanionBtn'), 'Instalar app companheiro');
  }

  setText($('#pairHelper'), 'O código aparece só enquanto a janela de pareamento estiver aberta no celular.');
  renderError(state === 'ERRO' ? snap.error : null, snap);

  const primary = $('#primaryBtn');
  const secondary = $('#secondaryBtn');
  const tertiary = $('#tertiaryBtn');
  show(secondary, true);
  show(tertiary, state === 'ERRO');
  setDisabled(primary, false);

  if (state === 'DESCONECTADO' && !ui.localPairing) {
    setText(primary, 'Procurar celular');
    setText(secondary, 'Inserir IP e porta');
  } else if (state === 'DESCOBERTO' && !ui.localPairing) {
    setText(primary, 'Parear');
    setText(secondary, 'Inserir IP e porta');
  } else if (pairingVisible) {
    setText(primary, ui.pairingBusy ? 'Pareando…' : 'Parear e conectar');
    setText(secondary, 'Cancelar');
    setDisabled($('#pairCode'), Boolean(ui.pairingBusy));
    setDisabled(primary, Boolean(ui.pairingBusy));
  } else if (state === 'CONECTADO') {
    setText(primary, 'Iniciar espelhamento');
    setText(secondary, 'Desconectar');
  } else if (state === 'TRANSMITINDO') {
    setText(primary, 'Parar espelhamento');
    setText(secondary, 'Desconectar');
  } else if (state === 'RECONEXIONANDO') {
    setText(primary, 'Tentar agora');
    setText(secondary, 'Parar');
  } else if (state === 'ERRO') {
    const fatal = snap.error && snap.error.fatal;
    setText(primary, 'Tentar novamente');
    setDisabled(primary, Boolean(fatal));
    setText(secondary, 'Inserir IP e porta');
    setText(tertiary, 'Copiar diagnóstico');
  }

  if (pairingVisible) {
    if (ui.pairError) {
      show($('#pairError'), true);
      setText($('#pairError'), ui.pairError);
    } else {
      show($('#pairError'), false);
    }
  }

  renderLogs(snap.logs);
  if (ui.logOpen !== undefined && $('#logsDetails')) {
    $('#logsDetails').open = Boolean(ui.logOpen);
  }
}

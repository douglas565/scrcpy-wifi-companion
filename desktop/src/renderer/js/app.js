import { $, setText, show, setDisabled } from './dom.js';
import { renderState, renderFooter, applyTheme } from './views.js';

let api = null;
let snapshot = null;
let config = null;
let versions = {};
let localPairing = false;
let pairingBusy = false;
let pairError = '';
let logOpen = false;
let currentView = 'state';

function toast(message) {
  const el = $('#toast');
  if (!el) return;
  setText(el, message);
  show(el, true);
  clearTimeout(toast._timer);
  toast._timer = setTimeout(() => show(el, false), 3000);
}

function rerender() {
  if (!config) return;
  const app = $('#stateView');
  const settings = $('#settingsView');
  if (app) app.hidden = currentView !== 'state';
  if (settings) settings.hidden = currentView !== 'settings';
  if (currentView === 'state') {
    renderState(snapshot, { localPairing, pairingBusy, pairError, logOpen });
  } else {
    renderSettingsForm();
  }
}

function renderSettingsForm() {
  if (!config) return;
  const m = config.mirror || {};
  const ui = config.ui || {};
  const set = (sel, value) => {
    const el = $(sel);
    if (!el) return;
    if (el.type === 'checkbox') el.checked = Boolean(value);
    else el.value = String(value);
  };
  set('#cfgAutoStart', m.autoStart);
  set('#cfgAutoReconnect', m.autoReconnect);
  set('#cfgAudioSource', m.audioSource);
  set('#cfgKeepAudio', m.keepAudioOnPhone);
  set('#cfgAudioCodec', m.audioCodec);
  set('#cfgMaxSize', m.maxSize);
  set('#cfgBitRate', m.videoBitRate);
  set('#cfgTheme', ui.theme);
  const keep = $('#cfgKeepAudio');
  if (keep) keep.disabled = m.audioSource !== 'playback';
  renderFooter(versions);
}

async function savePatch(patch) {
  try {
    config = await api.saveSettings(patch);
    toast('Salvo');
    if (patch.ui && patch.ui.theme) applyTheme(patch.ui.theme);
    renderSettingsForm();
  } catch {
    toast('Não foi possível salvar.');
  }
}

function validateManual() {
  const host = ($('#manualIp')?.value || '').trim();
  const portStr = ($('#manualPort')?.value || '').trim();
  const ipError = $('#manualIpError');
  const portError = $('#manualPortError');
  const ipv4 = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/;
  let ok = true;
  const validIp = ipv4.test(host) && host.split('.').every((p) => Number(p) >= 0 && Number(p) <= 255 && !(p.length > 1 && p.startsWith('0')));
  if (!validIp) {
    show(ipError, true);
    setText(ipError, 'Digite um IP válido, como 192.168.0.23.');
    ok = false;
  } else {
    show(ipError, false);
  }
  const port = Number(portStr);
  if (!/^\d{1,5}$/.test(portStr) || port < 1 || port > 65535) {
    show(portError, true);
    setText(portError, 'A porta precisa estar entre 1 e 65535.');
    ok = false;
  } else {
    show(portError, false);
  }
  return ok ? { host, port } : null;
}

function openManualModal() {
  show($('#manualModal'), true);
  show($('#manualIpError'), false);
  show($('#manualPortError'), false);
  const ip = $('#manualIp');
  if (ip) ip.focus();
}

function closeManualModal() {
  show($('#manualModal'), false);
}

function submitPair() {
  const input = $('#pairCode');
  const raw = (input?.value || '').replace(/\D/g, '');
  if (raw.length !== 6) {
    pairError = 'Código inválido — confira os 6 números no celular.';
    rerender();
    return;
  }
  pairingBusy = true;
  pairError = '';
  rerender();
  api.pair({ code: raw }).then((res) => {
    pairingBusy = false;
    if (!res || !res.ok) {
      pairError = 'Código inválido — confira os 6 números no celular.';
      if (res && res.errorCode === 'E_CONNECT_FAILED') pairError = 'O celular apareceu na rede, mas não aceitou a conexão.';
      if (res && res.errorCode === 'E_PAIR_FAILED') pairError = 'O celular recusou o pareamento depois de 3 tentativas.';
      rerender();
      return;
    }
    localPairing = false;
    if (input) input.value = '';
    rerender();
    toast('Código aceito. Conectando ao celular…');
  }).catch(() => {
    pairingBusy = false;
    pairError = 'Não foi possível parear. Tente de novo.';
    rerender();
  });
}

function onPrimary() {
  const state = snapshot ? snapshot.state : 'DESCONECTADO';
  if (state === 'DESCONECTADO') {
    api.scan(true);
    return;
  }
  if (state === 'DESCOBERTO' && !localPairing) {
    localPairing = true;
    pairError = '';
    rerender();
    const input = $('#pairCode');
    if (input) input.focus();
    return;
  }
  if (state === 'DESCOBERTO' || state === 'PAREANDO') {
    submitPair();
    return;
  }
  if (state === 'CONECTADO') {
    api.startMirror();
    return;
  }
  if (state === 'TRANSMITINDO') {
    api.stopMirror();
    return;
  }
  if (state === 'RECONEXIONANDO' || state === 'ERRO') {
    api.retry();
  }
}

function onSecondary() {
  const state = snapshot ? snapshot.state : 'DESCONECTADO';
  if (state === 'DESCONECTADO' || state === 'DESCOBERTO' || state === 'ERRO') {
    if (localPairing) {
      localPairing = false;
      pairError = '';
      rerender();
      return;
    }
    openManualModal();
    return;
  }
  if (state === 'PAREANDO') {
    localPairing = false;
    pairError = '';
    rerender();
    return;
  }
  if (state === 'CONECTADO' || state === 'TRANSMITINDO') {
    api.disconnect();
    return;
  }
  if (state === 'RECONEXIONANDO') {
    api.stop();
  }
}

async function copyDiagnostics() {
  try {
    await api.copyDiagnostics();
    toast('Diagnóstico copiado!');
  } catch {
    toast('Não foi possível copiar.');
  }
}

function wireEvents() {
  $('#primaryBtn')?.addEventListener('click', onPrimary);
  $('#secondaryBtn')?.addEventListener('click', onSecondary);
  $('#tertiaryBtn')?.addEventListener('click', copyDiagnostics);
  $('#copyDiagBtn')?.addEventListener('click', copyDiagnostics);
  $('#copyEndpointBtn')?.addEventListener('click', async () => {
    const text = $('#deviceEndpoint')?.textContent || '';
    try {
      await navigator.clipboard.writeText(text);
      toast('Copiado!');
    } catch {
      toast('Não foi possível copiar.');
    }
  });

  $('#themeBtn')?.addEventListener('click', async () => {
    const order = ['system', 'light', 'dark'];
    const current = (config && config.ui && config.ui.theme) || 'system';
    const next = order[(order.indexOf(current) + 1) % order.length];
    applyTheme(next);
    await savePatch({ ui: { theme: next } });
  });

  $('#settingsBtn')?.addEventListener('click', () => {
    currentView = 'settings';
    rerender();
  });
  $('#settingsBackBtn')?.addEventListener('click', () => {
    currentView = 'state';
    rerender();
  });
  $('#openLogsBtn')?.addEventListener('click', () => api.openPath('logs'));

  // Settings controls
  const bindCheck = (sel, patchFn) => {
    $(sel)?.addEventListener('change', (e) => savePatch(patchFn(e.target.checked)));
  };
  const bindSelect = (sel, patchFn) => {
    $(sel)?.addEventListener('change', (e) => savePatch(patchFn(e.target.value)));
  };
  bindCheck('#cfgAutoStart', (v) => ({ mirror: { autoStart: v } }));
  bindCheck('#cfgAutoReconnect', (v) => ({ mirror: { autoReconnect: v } }));
  bindSelect('#cfgAudioSource', (v) => ({ mirror: { audioSource: v } }));
  bindCheck('#cfgKeepAudio', (v) => ({ mirror: { keepAudioOnPhone: v } }));
  bindSelect('#cfgAudioCodec', (v) => ({ mirror: { audioCodec: v } }));
  bindSelect('#cfgMaxSize', (v) => ({ mirror: { maxSize: Number(v) } }));
  bindSelect('#cfgBitRate', (v) => ({ mirror: { videoBitRate: v } }));
  bindSelect('#cfgTheme', (v) => ({ ui: { theme: v } }));

  // Manual modal
  $('#manualCancelBtn')?.addEventListener('click', closeManualModal);
  $('#manualModal')?.addEventListener('click', (e) => {
    if (e.target === $('#manualModal')) closeManualModal();
  });
  $('#manualForm')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const data = validateManual();
    if (!data) return;
    const btn = $('#manualConnectBtn');
    setDisabled(btn, true);
    try {
      const res = await api.connectManual(data);
      if (res && res.ok) {
        closeManualModal();
      } else {
        toast('Não foi possível conectar. Confira o endereço.');
      }
    } finally {
      setDisabled(btn, false);
    }
  });

  // Pair input: only digits, max 6, Enter submits
  const codeInput = $('#pairCode');
  codeInput?.addEventListener('input', () => {
    const clean = codeInput.value.replace(/\D/g, '').slice(0, 6);
    if (codeInput.value !== clean) codeInput.value = clean;
    pairError = '';
    const errorEl = $('#pairError');
    if (errorEl) show(errorEl, false);
    setDisabled($('#primaryBtn'), clean.length !== 6);
  });
  codeInput?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      submitPair();
    } else if (e.key === 'Escape') {
      localPairing = false;
      pairError = '';
      rerender();
    }
  });

  $('#installCompanionBtn')?.addEventListener('click', async () => {
    const btn = $('#installCompanionBtn');
    setDisabled(btn, true);
    setText(btn, 'Instalando o app…');
    try {
      const res = await api.installCompanion();
      if (res && res.ok) toast('App instalado e permissão concedida.');
      else toast('Não foi possível instalar o app companheiro.');
    } finally {
      setDisabled(btn, false);
      rerender();
    }
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !$('#manualModal')?.hidden) closeManualModal();
    if (e.key === 'Escape' && localPairing && snapshot?.state === 'DESCOBERTO') {
      localPairing = false;
      pairError = '';
      rerender();
    }
  });
}

function applySnapshot(snap) {
  snapshot = snap || snapshot;
  if (snapshot && snapshot.error) {
    // mantém erro exibido via snapshot
  }
  rerender();
}

async function init() {
  api = window.companion;
  if (!api) {
    setText($('#stateBody'), 'Ponte do aplicativo indisponível.');
    return;
  }
  wireEvents();
  try {
    const data = await api.bootstrap();
    versions = (data && data.versions) || {};
    config = data && data.config;
    snapshot = data && data.snapshot;
    logOpen = Boolean(config && config.ui && config.ui.logOpen);
    if (config && config.ui && config.ui.theme) applyTheme(config.ui.theme);
    renderFooter(versions);
    rerender();
    api.onState((newSnap) => {
      // Se o estado saiu de PAREANDO/DESCOBERTO, limpa flags locais
      if (newSnap && newSnap.state !== 'PAREANDO' && newSnap.state !== 'DESCOBERTO') {
        localPairing = false;
        pairError = '';
        pairingBusy = false;
      }
      applySnapshot(newSnap);
    });
    api.onLog((line) => {
      if (!snapshot) return;
      snapshot.logs = [...(snapshot.logs || []), line].slice(-200);
      renderState(snapshot, { localPairing, pairingBusy, pairError, logOpen });
    });
  } catch {
    setText($('#stateBody'), 'Não foi possível carregar o aplicativo.');
  }
}

init();

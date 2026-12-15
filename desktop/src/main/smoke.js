'use strict';

const fs = require('node:fs');
const path = require('node:path');

function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function baseSnapshot(state) {
  const now = new Date().toISOString();
  return {
    state,
    since: now,
    phase: null,
    discovery: { active: true, lastScanAt: now, services: [] },
    device: null,
    pairing: null,
    reconnect: null,
    scrcpy: null,
    companion: { installed: null, permissionGranted: null, packageName: 'com.douglas565.scrcpywifi' },
    error: null,
    warnings: [],
    logs: [
      { ts: now, level: 'info', module: 'app', msg: 'Aplicativo iniciado' },
      { ts: now, level: 'info', module: 'app.discovery', msg: 'Procurando na rede…' },
    ],
  };
}

function smokeSnapshots() {
  const now = new Date().toISOString();
  const device = {
    serial: '192.168.0.23:41023',
    host: '192.168.0.23',
    port: 41023,
    model: 'Pixel_8',
    androidSdk: 35,
    androidRelease: '15',
    endpoint: '192.168.0.23:41023',
  };
  const out = [];

  const d0 = baseSnapshot('DESCONECTADO');
  out.push({ name: 'desconectado', snap: d0 });

  const d1 = baseSnapshot('DESCOBERTO');
  d1.discovery.services = [
    { name: 'adb-14141FDF600081-QXjCrW', type: 'pairing', host: '192.168.0.23', port: 37215, raw: '' },
    { name: 'adb-14141FDF600081-TnSdi9', type: 'connect', host: '192.168.0.23', port: 41023, raw: '' },
  ];
  d1.logs.push({ ts: now, level: 'info', module: 'app.discovery', msg: 'Serviço mDNS encontrado' });
  out.push({ name: 'descoberto', snap: d1 });

  const d2 = baseSnapshot('PAREANDO');
  d2.phase = 'pair';
  d2.pairing = { endpoint: '192.168.0.23:37215', busy: false };
  d2.discovery.services = d1.discovery.services;
  out.push({ name: 'pareando', snap: d2 });

  const d3 = baseSnapshot('TRANSMITINDO');
  d3.phase = null;
  d3.device = device;
  d3.scrcpy = { pid: 4242, audioSource: 'playback', audioDup: false, startedAt: now };
  d3.companion = { installed: true, permissionGranted: true, packageName: 'com.douglas565.scrcpywifi' };
  d3.logs.push({ ts: now, level: 'info', module: 'app.scrcpy', msg: 'INFO: Device: Pixel 8' });
  d3.logs.push({ ts: now, level: 'info', module: 'app', msg: 'Transmitindo (vídeo + áudio)' });
  out.push({ name: 'transmitindo', snap: d3 });

  const d4 = baseSnapshot('ERRO');
  d4.error = {
    code: 'E_CONNECT_FAILED',
    title: 'O celular não aceitou a conexão',
    detail: 'O celular apareceu na rede, mas não aceitou a conexão.',
    hint: 'Veja se a Depuração sem fio continua ligada e se o celular está na mesma rede Wi-Fi.',
    actions: ['RETRY', 'MANUAL_ENDPOINT'],
    fatal: false,
  };
  d4.logs.push({ ts: now, level: 'error', module: 'app.connector', msg: 'E_CONNECT_FAILED' });
  out.push({ name: 'erro', snap: d4 });

  const d5 = baseSnapshot('RECONEXIONANDO');
  d5.device = device;
  d5.phase = 'reconnect';
  d5.reconnect = { attempt: 2, maxAttempts: 12, nextRetryMs: 4000, lastErrorCode: 'E_LINK_LOST' };
  d5.logs.push({ ts: now, level: 'warn', module: 'app', msg: 'A conexão caiu; tentando de novo em 4s' });
  out.push({ name: 'reconexionando', snap: d5 });

  return out;
}

async function runSmoke(win, outDir) {
  fs.mkdirSync(outDir, { recursive: true });
  try {
    win.setContentSize(420, 640);
  } catch {
    /* ignore */
  }
  await wait(500);
  const snapshots = smokeSnapshots();
  for (const { name, snap } of snapshots) {
    win.webContents.send('state:update', snap);
    await wait(350);
    const geom = await win.webContents.executeJavaScript(`(() => {
      const rect = (sel) => {
        const el = document.querySelector(sel);
        if (!el || el.hidden || el.offsetParent === null) return null;
        const b = el.getBoundingClientRect();
        return { top: Math.round(b.top), bottom: Math.round(b.bottom) };
      };
      return {
        viewport: { w: window.innerWidth, h: window.innerHeight },
        hero: rect('#heroCard'),
        actions: rect('#actions'),
        primary: rect('#primaryBtn'),
        secondary: rect('#secondaryBtn'),
        pairing: rect('#pairingCard'),
        error: rect('#errorCard'),
      };
    })()`);
    const vh = geom.viewport.h;
    const primaryFold = Boolean(geom.primary && geom.primary.bottom <= vh);
    console.log(
      `[smoke] ${name} dobra=${vh}px primary=${geom.primary ? geom.primary.top + '-' + geom.primary.bottom : 'oculto'} visibleSemRolagem=${primaryFold} ordem=${JSON.stringify({ hero: geom.hero, actions: geom.actions })}`,
    );
    const image = await win.webContents.capturePage();
    const file = path.join(outDir, `${name}.png`);
    fs.writeFileSync(file, image.toPNG());
    console.log(`[smoke] ${name} → ${file} (${fs.statSync(file).size} bytes)`);
  }
  console.log('[smoke] concluído');
}

module.exports = { runSmoke, smokeSnapshots };

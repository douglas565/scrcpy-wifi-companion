'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { EventEmitter } = require('node:events');
const { Orchestrator } = require('../src/core/orchestrator');
const { DEFAULT_CONFIG } = require('../src/core/configStore');

function fakeDeps(overrides = {}) {
  const adb = {
    startServer: async () => {},
    mdnsCheck: async () => ({ ok: true, daemon: 'x' }),
    mdnsServices: async () => 'List of discovered mdns services\nadb-1 _adb-tls-connect._tcp 192.168.0.23:41023\n',
    devices: async () => 'List of devices attached\n192.168.0.23:41023 device model:Pixel_8\n',
    connect: async () => ({ ok: true, message: 'connected to x' }),
    disconnect: async () => {},
    shell: async (serial, args) => {
      if (args.includes('ro.product.model')) return { stdout: 'Pixel_8\n' };
      if (args.includes('ro.build.version.release')) return { stdout: '15\n' };
      if (args.includes('ro.build.version.sdk')) return { stdout: '35\n' };
      if (args.includes('dumpsys')) return { stdout: 'WRITE_SECURE_SETTINGS: granted=true\n' };
      return { stdout: 'Success\n' };
    },
    install: async () => ({ ok: true, message: 'Success' }),
    pair: async () => ({ ok: true, guid: 'g' }),
    ...overrides.adb,
  };
  const runner = new EventEmitter();
  runner.started = false;
  runner.pid = 1234;
  runner.start = overrides.runnerStart || (async () => { runner.started = true; });
  runner.stop = overrides.runnerStop || (async () => { runner.started = false; });
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'orch-test-'));
  const store = {
    config: JSON.parse(JSON.stringify(DEFAULT_CONFIG)),
    getConfig() { return this.config; },
    applyPatch(patch) {
      const { applyPatch } = require('../src/core/configStore');
      this.config = applyPatch(this.config, patch);
      return this.config;
    },
    save(cfg) { this.config = cfg || this.config; return this.config; },
  };
  const logger = {
    entries: [],
    info(m, d) { const e = { ts: new Date().toISOString(), level: 'info', module: 'test', msg: String(m), data: d ? JSON.stringify(d) : undefined }; this.entries.push(e); return e; },
    warn(m) { return this.info(m); },
    error(m) { return this.info(m); },
    debug(m, d) { return this.info(m, d); },
    recent(n) { return this.entries.slice(-(n || 200)); },
    flush() {},
  };
  const paths = { userData: dir, logsDir: path.join(dir, 'logs'), apkPath: path.join(dir, 'companion.apk') };
  fs.writeFileSync(paths.apkPath, 'apk');
  return { adb, runner, store, logger, paths };
}

test('orchestrator: init e snapshot completos', async () => {
  const deps = fakeDeps();
  const orch = new Orchestrator(deps);
  const snap = await orch.init();
  assert.equal(snap.state, 'DESCONECTADO');
  assert.equal(snap.discovery.active, true);
  assert.equal(snap.companion.packageName, 'com.douglas565.scrcpywifi');
  await orch.shutdown();
});

test('orchestrator: init com adb.startServer falhando e mdns desligado', async () => {
  let deps = fakeDeps({ adb: { startServer: async () => { throw new Error('no adb'); } } });
  let orch = new Orchestrator(deps);
  let snap = await orch.init();
  assert.equal(snap.error.code, 'E_ADB_START');
  await orch.shutdown();

  deps = fakeDeps({ adb: { mdnsCheck: async () => ({ ok: false }) } });
  orch = new Orchestrator(deps);
  snap = await orch.init();
  assert.equal(snap.error.code, 'E_MDNS_DISABLED');
  await orch.shutdown();
});

test('orchestrator: scan encontra serviço connect e conecta', async () => {
  const deps = fakeDeps();
  const orch = new Orchestrator(deps);
  await orch.init();
  const res = await orch.requestConnect();
  assert.equal(res.ok, true);
  const snap = orch.getSnapshot();
  assert.equal(snap.state, 'CONECTADO');
  assert.equal(snap.device.serial, '192.168.0.23:41023');
  assert.equal(snap.device.model, 'Pixel_8');
  await orch.shutdown();
});

test('orchestrator: descoberta vazia (SCAN_EMPTY) e serviço só de pareamento', async () => {
  const deps = fakeDeps({ adb: { mdnsServices: async () => 'List of discovered mdns services\n' } });
  const orch = new Orchestrator(deps);
  await orch.init();
  await orch.setDiscovery(true);
  await orch._scanTick();
  assert.equal(orch.getSnapshot().state, 'DESCONECTADO');
  await orch.shutdown();

  const deps2 = fakeDeps({
    adb: { mdnsServices: async () => 'List of discovered mdns services\nadb-1 _adb-tls-pairing._tcp 192.168.0.23:37215\n' },
  });
  const orch2 = new Orchestrator(deps2);
  await orch2.init();
  await orch2.requestConnect();
  assert.equal(orch2.getSnapshot().state, 'DESCOBERTO');
  await orch2.shutdown();
});

test('orchestrator: manual endpoint inválido → E_BAD_REQUEST; válido conecta', async () => {
  const deps = fakeDeps();
  const orch = new Orchestrator(deps);
  await orch.init();
  let r = await orch.requestManualEndpoint({ host: 'bad host', port: 1 });
  assert.deepEqual(r, { ok: false, errorCode: 'E_BAD_REQUEST' });
  r = await orch.requestManualEndpoint({ host: '192.168.0.23', port: 41023 });
  assert.equal(r.ok, true);
  assert.equal(orch.getSnapshot().state, 'CONECTADO');
  await orch.shutdown();
});

test('orchestrator: requestPair valida código e erros', async () => {
  let deps = fakeDeps({ adb: { pair: async () => ({ ok: false, code: 'PAIR_CODE_INVALID' }) } });
  let orch = new Orchestrator(deps);
  await orch.init();
  let r = await orch.requestPair({ endpoint: '192.168.0.23:37215', code: '12' });
  assert.equal(r.errorCode, 'E_PAIR_CODE');
  r = await orch.requestPair({ endpoint: '192.168.0.23:37215', code: '123456' });
  assert.equal(r.errorCode, 'E_PAIR_CODE');
  assert.equal(orch.getSnapshot().state, 'PAREANDO');
  await orch.shutdown();

  deps = fakeDeps({ adb: { pair: async () => ({ ok: false, code: 'PAIR_UNREACHABLE' }) } });
  orch = new Orchestrator(deps);
  await orch.init();
  r = await orch.requestPair({ endpoint: '192.168.0.23:37215', code: '123456' });
  assert.equal(r.errorCode, 'E_CONNECT_FAILED');
  assert.equal(orch.getSnapshot().state, 'ERRO');
  await orch.shutdown();

  deps = fakeDeps({ adb: { pair: async () => ({ ok: false, code: 'OTHER' }) } });
  orch = new Orchestrator(deps);
  await orch.init();
  r = await orch.requestPair({ endpoint: '192.168.0.23:37215', code: '123456' });
  assert.equal(r.ok, false);
  await orch.shutdown();

  deps = fakeDeps();
  orch = new Orchestrator(deps);
  await orch.init();
  r = await orch.requestPair({ endpoint: '192.168.0.23:37215', code: '123456' });
  assert.equal(r.ok, true);
  assert.equal(r.serial, '192.168.0.23:41023');
  await orch.shutdown();
});

test('orchestrator: start/stop mirror e disconnect', async () => {
  const deps = fakeDeps();
  const orch = new Orchestrator(deps);
  await orch.init();
  await orch.requestConnect();
  await orch.requestStartMirror();
  assert.equal(orch.getSnapshot().state, 'TRANSMITINDO');
  await orch.requestStopMirror();
  assert.equal(orch.getSnapshot().state, 'CONECTADO');
  await orch.requestDisconnect();
  assert.equal(orch.getSnapshot().state, 'DESCONECTADO');
  await orch.shutdown();
});

test('orchestrator: scrcpy exit com fallback de áudio e reconexão', async () => {
  const deps = fakeDeps();
  const orch = new Orchestrator(deps);
  await orch.init();
  await orch.requestConnect();
  await orch.requestStartMirror();
  assert.equal(orch.getSnapshot().state, 'TRANSMITINDO');
  // Falha de áudio opus → reinicia com aac
  deps.runner.emit('line', 'ERROR: Failed to initialize audio/opus');
  deps.runner.emit('exit', { code: 1, signal: null, uptimeMs: 10 });
  await new Promise((r) => setTimeout(r, 10));
  assert.equal(orch.getSnapshot().state, 'TRANSMITINDO');
  // Sem falha de áudio → cai para reconexão
  deps.runner.emit('exit', { code: 1, signal: null, uptimeMs: 10 });
  await new Promise((r) => setTimeout(r, 10));
  assert.equal(orch.getSnapshot().state, 'RECONEXIONANDO');
  assert.equal(orch.getSnapshot().reconnect.attempt, 1);
  await orch.shutdown();
});

test('orchestrator: installCompanion e updateConfig', async () => {
  let deps = fakeDeps();
  let orch = new Orchestrator(deps);
  await orch.init();
  let r = await orch.installCompanion();
  assert.equal(r.errorCode, 'E_BAD_REQUEST');
  await orch.requestConnect();
  r = await orch.installCompanion();
  assert.equal(r.ok, true);
  assert.equal(r.granted, true);
  const cfg = orch.updateConfig({ ui: { theme: 'dark' } });
  assert.equal(cfg.ui.theme, 'dark');
  await orch.shutdown();

  deps = fakeDeps({ adb: { install: async () => ({ ok: false, message: 'fail' }) } });
  orch = new Orchestrator(deps);
  await orch.init();
  await orch.requestConnect();
  r = await orch.installCompanion();
  assert.equal(r.errorCode, 'E_INSTALL_FAILED');
  await orch.shutdown();

  deps = fakeDeps({ adb: { shell: async (s, args) => (args.includes('dumpsys') ? { stdout: 'granted=false' } : { stdout: '35' }) } });
  orch = new Orchestrator(deps);
  await orch.init();
  await orch.requestConnect();
  r = await orch.installCompanion();
  assert.equal(r.errorCode, 'E_GRANT_FAILED');
  await orch.shutdown();

  deps = fakeDeps();
  deps.paths.apkPath = path.join(deps.paths.userData, 'missing.apk');
  orch = new Orchestrator(deps);
  await orch.init();
  await orch.requestConnect();
  r = await orch.installCompanion();
  assert.equal(r.errorCode, 'E_APK_MISSING');
  await orch.shutdown();
});

test('orchestrator: requestStartMirror sem conexão, requestRetry em erro e requestStop', async () => {
  const deps = fakeDeps();
  const orch = new Orchestrator(deps);
  await orch.init();
  assert.equal((await orch.requestStartMirror()).ok, false);
  await orch.requestStop();
  assert.equal(orch.getSnapshot().state, 'DESCONECTADO');
  const retry = await orch.requestRetry();
  assert.equal(retry.ok, false);
  await orch.shutdown();
});

test('orchestrator: escolha de fonte de áudio, serviço explícito e falha de mDNS', async () => {
  const deps = fakeDeps();
  const orch = new Orchestrator(deps);
  await orch.init();
  orch._config.mirror.audioSource = 'auto';
  orch._device = { androidSdk: 35 };
  assert.equal(orch._chooseAudioSource(), 'playback');
  orch._device = { androidSdk: 31 };
  assert.equal(orch._chooseAudioSource(), 'output');
  orch._config.mirror.audioSource = 'playback';
  assert.equal(orch._chooseAudioSource(), 'output');
  orch._config.mirror.audioSource = 'none';
  assert.equal(orch._chooseAudioSource(), 'none');
  orch._config.mirror.audioSource = 'auto';
  orch._device = { androidSdk: 35 };

  let r = await orch.requestConnect({ type: 'pairing', name: 'p', host: '192.168.0.23', port: 37215 });
  assert.equal(r.ok, true);
  assert.equal(orch.getSnapshot().state, 'DESCOBERTO');
  r = await orch.requestConnect({ type: 'connect', name: 'c', host: '192.168.0.23', port: 41023 });
  assert.equal(r.ok, true);
  assert.equal(orch.getSnapshot().state, 'CONECTADO');
  await orch.shutdown();

  const deps2 = fakeDeps({ adb: { mdnsServices: async () => { throw new Error('mdns fail'); } } });
  const orch2 = new Orchestrator(deps2);
  await orch2.init();
  await orch2.setDiscovery(true);
  await orch2._scanTick();
  await orch2._scanTick();
  await orch2._scanTick();
  assert.equal(orch2.getSnapshot().error.code, 'E_MDNS_DISABLED');
  await orch2.shutdown();
});

test('orchestrator: manual endpoint falha e replanejamento de retry', async () => {
  const deps = fakeDeps({
    adb: {
      devices: async () => 'List of devices attached\n',
    },
  });
  const orch = new Orchestrator(deps);
  await orch.init();
  const r = await orch.requestManualEndpoint({ host: '192.168.0.23', port: 41023 });
  assert.equal(r.ok, false);
  assert.equal(orch.getSnapshot().state, 'RECONEXIONANDO');
  // Executa um tick de retry sem serviço para exercitar RETRY_FAIL/SCHEDULE_RETRY
  await orch._retryTick();
  assert.equal(orch.getSnapshot().state, 'RECONEXIONANDO');
  await orch.shutdown();
});

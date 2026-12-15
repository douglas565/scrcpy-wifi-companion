'use strict';

const { EventEmitter } = require('node:events');
const fs = require('node:fs');
const path = require('node:path');

const { createStateMachine } = require('./stateMachine');
const { parseMdnsServices, pickServices } = require('./mdnsParser');
const { parseDevices, findTargetSerial } = require('./devicesParser');
const { ensureConnected } = require('./connector');
const { pairAndConnect, isValidHost, isValidPort, isValidEndpoint } = require('./pairing');
const { backoffDelaySeconds } = require('./backoff');
const { classifyScrcpyFailure } = require('./scrcpyRunner');
const { ERRORS, getError } = require('./errors');
const { interpolate, AUX } = require('./strings');
const configStoreModule = require('./configStore');

const FATAL_CODES = new Set(['E_ANDROID_OLD', 'E_SCRCPY_MISSING', 'E_ADB_MISSING', 'E_APK_MISSING']);

class Orchestrator extends EventEmitter {
  constructor(deps = {}) {
    super();
    this.adb = deps.adb;
    this.runner = deps.runner;
    this.store = deps.store;
    this.logger = deps.logger;
    this.paths = deps.paths || {};
    this.clock = typeof deps.clock === 'function' ? deps.clock : () => Date.now();

    this._config = deps.config || (this.store && typeof this.store.getConfig === 'function' ? this.store.getConfig() : configStoreModule.DEFAULT_CONFIG);
    this.sm = createStateMachine({ maxAttempts: this._config.connection.maxAttempts });
    this._since = new Date(this.clock()).toISOString();
    this._discovery = { active: false, lastScanAt: null, services: [], misses: 0 };
    this._device = null;
    this._pairing = null;
    this._scrcpy = null;
    this._companion = { installed: null, permissionGranted: null, packageName: this._config.companion.packageName };
    this._error = null;
    this._warnings = [];
    this._logs = [];
    this._retryAt = 0;
    this._retryMaxMs = 0;
    this._timers = {};
    this._started = false;
    this._mirrorStopping = false;
    this._manualService = null;
    this._lastService = null;
    this._audioFallback = { source: null, codec: null, noAudio: false };
    this._scrcpyLines = [];
    this._client = { phase: 'first-connect' };
    this._discoveryFailures = 0;

    this._bindRunner();
  }

  _log(level, msg, data) {
    if (!this.logger) return;
    const fn = this.logger[level] || this.logger.info;
    const entry = fn.call(this.logger, msg, data);
    if (entry) {
      this._logs.push(entry);
      if (this._logs.length > 200) this._logs.shift();
    }
  }

  _bindRunner() {
    if (!this.runner || typeof this.runner.on !== 'function') return;
    this.runner.on('line', (line) => {
      this._scrcpyLines.push(line);
      if (this._scrcpyLines.length > 100) this._scrcpyLines.shift();
      this._log('debug', line, { source: 'scrcpy' });
    });
    this.runner.on('started', () => {
      this._setScrcpyInfo();
      this._emitState(true);
    });
    this.runner.on('exit', (info) => {
      const wasMirroring = this.sm.getState() === 'TRANSMITINDO';
      this._scrcpy = null;
      if (!wasMirroring || this._mirrorStopping) return;
      this._handleScrcpyFailure(info || {});
    });
  }

  _setScrcpyInfo() {
    const serial = this._device && this._device.serial;
    const audioSource = this._audioFallback.noAudio
      ? 'none'
      : this._audioFallback.source || this._chooseAudioSource();
    const audioDup = audioSource === 'playback' && Boolean(this._config.mirror.keepAudioOnPhone);
    this._scrcpy = {
      pid: this.runner && typeof this.runner.pid === 'number' ? this.runner.pid : 0,
      audioSource,
      audioDup,
      startedAt: new Date(this.clock()).toISOString(),
    };
    void serial;
  }

  _chooseAudioSource() {
    const pref = this._config.mirror.audioSource;
    const sdk = (this._device && this._device.androidSdk) || 0;
    if (pref === 'auto') return sdk >= 33 ? 'playback' : 'output';
    if (pref === 'playback') return sdk >= 33 ? 'playback' : 'output';
    if (pref === 'output') return 'output';
    return 'none';
  }

  _addWarning(code) {
    if (!this._warnings.includes(code)) this._warnings.push(code);
  }

  _removeWarning(code) {
    this._warnings = this._warnings.filter((w) => w !== code);
  }

  _errorFromCode(code) {
    const base = getError(code);
    const detailVars = {
      lastLine: this._lastScrcpyLine() || '',
      max: this.sm.getContext().maxAttempts,
    };
    const rendered = {
      code: base.code,
      title: base.title,
      detail: interpolate(base.detail, detailVars),
      actions: base.actions.slice(),
      fatal: Boolean(base.fatal),
    };
    if (base.hint) rendered.hint = interpolate(base.hint, detailVars);
    return rendered;
  }

  _lastScrcpyLine() {
    for (let i = this._scrcpyLines.length - 1; i >= 0; i -= 1) {
      if (this._scrcpyLines[i].trim()) return this._scrcpyLines[i].trim();
    }
    return '';
  }

  _setError(code) {
    this._error = this._errorFromCode(code);
  }

  _clearError() {
    this._error = null;
  }

  getSnapshot() {
    const ctx = this.sm.getContext();
    const now = this.clock();
    const inReconnect = this.sm.getState() === 'RECONEXIONANDO';
    const nextRetryMs = inReconnect ? Math.max(0, Math.min(this._retryMaxMs, this._retryAt ? this._retryAt - now : 0)) : 0;
    const since = this._since;
    const logs = this.logger && typeof this.logger.recent === 'function' ? this.logger.recent(200) : this._logs.slice(-200);
    const device = this._device ? { ...this._device } : null;
    return {
      state: this.sm.getState(),
      since,
      phase: ctx.phase,
      discovery: {
        active: this._discovery.active,
        lastScanAt: this._discovery.lastScanAt,
        services: this._discovery.services.map((s) => ({ ...s })),
      },
      device,
      pairing: this._pairing ? { ...this._pairing } : null,
      reconnect: inReconnect
        ? {
            attempt: ctx.attempt,
            maxAttempts: ctx.maxAttempts,
            nextRetryMs,
            lastErrorCode: ctx.lastErrorCode,
          }
        : null,
      scrcpy: this._scrcpy ? { ...this._scrcpy } : null,
      companion: { ...this._companion },
      error: this._error ? { ...this._error } : null,
      warnings: this._warnings.slice(),
      logs: logs.map((l) => ({ ...l })),
    };
  }

  _emitState(force = false) {
    if (force) this._since = new Date(this.clock()).toISOString();
    this.emit('state', this.getSnapshot());
  }

  _setTimer(name, fn, ms) {
    if (this._timers[name]) clearTimeout(this._timers[name]);
    this._timers[name] = setTimeout(() => {
      delete this._timers[name];
      try {
        fn();
      } catch (err) {
        this._log('error', 'timer falhou', String(err && err.message ? err.message : err));
      }
    }, ms);
    if (this._timers[name].unref) this._timers[name].unref();
    return this._timers[name];
  }

  _clearTimer(name) {
    if (this._timers[name]) {
      clearTimeout(this._timers[name]);
      delete this._timers[name];
    }
  }

  _clearAllTimers() {
    for (const name of Object.keys(this._timers)) {
      clearTimeout(this._timers[name]);
      delete this._timers[name];
    }
  }

  _applyConfig() {
    if (this.store && typeof this.store.save === 'function') {
      this._config = this.store.save(this._config) || this._config;
    }
  }

  async init() {
    this._config = this.store && typeof this.store.getConfig === 'function' ? this.store.getConfig() : this._config;
    if (this.store && typeof this.store.applyPatch === 'function') {
      this._config = this.store.applyPatch(this._config);
    }
    this.sm = createStateMachine({ maxAttempts: this._config.connection.maxAttempts });
    this._companion.packageName = this._config.companion.packageName;
    if (this.paths.logsDir) {
      try {
        fs.mkdirSync(this.paths.logsDir, { recursive: true });
      } catch {
        /* ignore */
      }
    }
    this._started = true;
    try {
      await this.adb.startServer();
    } catch {
      this._setError('E_ADB_START');
      this._log('error', 'adb start-server falhou');
      this._emitState(true);
      return this.getSnapshot();
    }
    try {
      const check = await this.adb.mdnsCheck();
      if (!check || !check.ok) this._setError('E_MDNS_DISABLED');
    } catch {
      this._setError('E_MDNS_DISABLED');
    }
    if (this._config.ui.autoDiscover !== false) {
      await this.setDiscovery(true);
    }
    this._emitState(true);
    return this.getSnapshot();
  }

  async setDiscovery(active) {
    const on = Boolean(active);
    this._discovery.active = on;
    this._clearTimer('discovery');
    if (on) {
      this._scheduleDiscovery(0);
    }
    this._emitState();
  }

  _scheduleDiscovery(delay) {
    this._clearTimer('discovery');
    const ms = Number.isFinite(delay) ? delay : this._config.connection.mdnsPollMs || 3000;
    this._setTimer('discovery', () => this._scanTick(), ms);
  }

  async _scanTick() {
    if (!this._discovery.active) return;
    const state = this.sm.getState();
    if (state !== 'DESCONECTADO' && state !== 'DESCOBERTO') {
      this._scheduleDiscovery();
      return;
    }
    let stdout = '';
    try {
      stdout = await this.adb.mdnsServices();
      this._discoveryFailures = 0;
    } catch {
      this._discoveryFailures += 1;
      if (this._discoveryFailures >= 3) {
        this._setError('E_MDNS_DISABLED');
        this._emitState();
      }
      this._scheduleDiscovery();
      return;
    }
    const services = parseMdnsServices(stdout || '');
    const picked = pickServices(services, this._device && this._device.host);
    const list = [picked.pairing, picked.connect, picked.legacy].filter(Boolean);
    this._discovery.services = list;
    this._discovery.lastScanAt = new Date(this.clock()).toISOString();

    if (list.length === 0) {
      this._discovery.misses += 1;
      if (this.sm.getState() === 'DESCOBERTO' && this._discovery.misses >= 2) {
        this._transition('SCAN_EMPTY', { misses: this._discovery.misses });
      } else {
        this._emitState();
      }
      this._scheduleDiscovery();
      return;
    }

    this._discovery.misses = 0;
    this._lastService = picked.connect || picked.pairing;
    if (this.sm.getState() === 'DESCONECTADO') {
      const hasConnect = Boolean(picked.connect);
      const res = this._transition('SERVICE_FOUND', { connect: hasConnect, service: hasConnect ? picked.connect : picked.pairing });
      if (res.changed) {
        if (hasConnect) await this._connectNow(picked.connect);
      }
    } else if (this.sm.getState() === 'DESCOBERTO' && picked.connect) {
      // Já pareado: conecta sozinho quando surge o serviço de conexão.
      const res = this._transition('USER_CONNECT', {});
      if (res.changed) await this._connectNow(picked.connect);
    } else {
      this._emitState();
    }
    if (this._discovery.active) this._scheduleDiscovery();
  }

  _transition(event, payload) {
    const res = this.sm.send(event, payload);
    if (res.changed) {
      this._since = new Date(this.clock()).toISOString();
      if (res.effects.includes('EMIT_ERROR')) {
        const ctx = this.sm.getContext();
        if (ctx.lastErrorCode) this._setError(ctx.lastErrorCode);
      }
      if (res.effects.includes('STOP_SCRCPY')) this._stopRunnerSafe();
      if (res.effects.includes('CANCEL_RETRY')) this._cancelRetry();
      if (res.effects.includes('ADB_DISCONNECT')) this._adbDisconnectSafe();
      if (res.effects.includes('CANCEL_PAIR')) this._pairing = null;
      this._emitState(true);
    }
    return res;
  }

  async _stopRunnerSafe() {
    if (!this.runner || typeof this.runner.stop !== 'function') return;
    try {
      await this.runner.stop();
    } catch {
      /* ignore */
    }
    this._scrcpy = null;
  }

  async _adbDisconnectSafe() {
    try {
      await this.adb.disconnect(this._device && this._device.endpoint ? this._device.endpoint : undefined);
    } catch {
      /* ignore */
    }
  }

  _cancelRetry() {
    this._clearTimer('retry');
    this._retryAt = 0;
    this._retryMaxMs = 0;
  }

  async _connectNow(service) {
    const svc = service || (this._discovery.services.find((s) => s.type === 'connect') || null);
    this._pairing = { endpoint: null, busy: true };
    let result;
    try {
      result = await ensureConnected({ adb: this.adb }, { connectService: svc, lastHost: this._config.device.lastHost });
    } catch {
      result = { ok: false, errorCode: 'E_CONNECT_FAILED' };
    }
    this._pairing = null;
    if (result.ok) {
      await this._onConnected(result.serial, svc);
    } else {
      this._onConnectFailed(result.errorCode || 'E_CONNECT_FAILED');
    }
    return result;
  }

  async _onConnected(serial, svc) {
    const host = (svc && svc.host) || (this._device && this._device.host) || null;
    const port = (svc && svc.port) || (this._device && this._device.port) || null;
    this._device = {
      serial,
      host,
      port,
      endpoint: host && port ? `${host}:${port}` : serial,
    };
    this._discovery.misses = 0;
    const stateBefore = this.sm.getState();
    const res = this._transition('CONNECT_OK', { autoStart: this._config.mirror.autoStart });
    await this._loadDeviceInfo(serial);
    if (stateBefore === 'PAREANDO' || stateBefore === 'RECONEXIONANDO' || stateBefore === 'DESCONECTADO' || stateBefore === 'DESCOBERTO') {
      this._config.device.lastSerial = serial;
      if (host) this._config.device.lastHost = host;
      if (this._device.model) this._config.device.lastModel = this._device.model;
      this._applyConfig();
    }
    this._clearError();
    // Ao chegar em CONECTADO (sem resumeMirror), autoStart agenda AUTO_START_MIRROR.
    if (this.sm.getState() === 'CONECTADO' && this._config.mirror.autoStart) {
      this._clearTimer('autoStart');
      this._setTimer('autoStart', () => {
        if (this.sm.getState() === 'CONECTADO') {
          const r = this._transition('AUTO_START_MIRROR', {});
          if (r.changed) this._startScrcpy();
        }
      }, 300);
    } else if (this.sm.getState() === 'TRANSMITINDO' && res.effects.includes('START_SCRCPY')) {
      await this._startScrcpy();
    }
    this._emitState();
  }

  _onConnectFailed(errorCode) {
    if (FATAL_CODES.has(errorCode)) {
      this._transition('FATAL', { code: errorCode });
      return;
    }
    const state = this.sm.getState();
    if (state === 'RECONEXIONANDO') {
      const res = this._transition('RETRY_FAIL', { errorCode });
      if (res.effects.includes('SCHEDULE_RETRY')) this._scheduleRetry();
    } else if (state === 'CONECTADO' || state === 'TRANSMITINDO') {
      this._transition('LINK_LOST', {});
    } else {
      this._transition('FATAL', { code: errorCode });
    }
  }

  async _loadDeviceInfo(serial) {
    try {
      const [modelRes, releaseRes, sdkRes] = await Promise.all([
        this.adb.shell(serial, ['getprop', 'ro.product.model']),
        this.adb.shell(serial, ['getprop', 'ro.build.version.release']),
        this.adb.shell(serial, ['getprop', 'ro.build.version.sdk']),
      ]);
      const model = (modelRes && modelRes.stdout ? modelRes.stdout : '').trim() || 'Celular';
      const release = (releaseRes && releaseRes.stdout ? releaseRes.stdout : '').trim() || '';
      const sdk = Number(((sdkRes && sdkRes.stdout) || '').trim());
      this._device = { ...(this._device || { serial }), serial, model, androidRelease: release, androidSdk: Number.isFinite(sdk) ? sdk : 0 };
      if (this._device.model) this._config.device.lastModel = this._device.model;
    } catch {
      /* mantém o básico */
    }
    this._emitState();
  }

  _scheduleRetry() {
    const ctx = this.sm.getContext();
    const delay = backoffDelaySeconds(ctx.attempt) * 1000;
    this._retryMaxMs = delay;
    this._retryAt = this.clock() + delay;
    this._log('info', `Nova tentativa em ${Math.round(delay / 1000)}s (tentativa ${ctx.attempt}/${ctx.maxAttempts})`);
    this._clearTimer('retry');
    this._setTimer('retry', () => this._retryTick(), delay);
    this._emitState();
  }

  async _retryTick() {
    if (this.sm.getState() !== 'RECONEXIONANDO') return;
    this._retryAt = 0;
    let svc = this._manualService;
    if (!svc) {
      try {
        const stdout = await this.adb.mdnsServices();
        const services = parseMdnsServices(stdout || '');
        const picked = pickServices(services, this._config.device.lastHost);
        this._discovery.services = [picked.pairing, picked.connect, picked.legacy].filter(Boolean);
        this._discovery.lastScanAt = new Date(this.clock()).toISOString();
        svc = picked.connect || picked.pairing;
      } catch {
        svc = null;
      }
    }
    if (svc || this._manualService) {
      const result = await this._connectNow(svc);
      if (result && result.ok) return;
    } else {
      const res = this._transition('RETRY_FAIL', {});
      if (res.effects.includes('SCHEDULE_RETRY')) this._scheduleRetry();
    }
  }

  async requestConnect(service) {
    if (service) {
      if (service.type === 'pairing') {
        this._transition('SERVICE_FOUND', { connect: false, service });
        return { ok: true };
      }
      const current = this.sm.getState();
      const ev = current === 'DESCOBERTO' ? 'USER_CONNECT' : 'SERVICE_FOUND';
      this._transition(ev, { connect: true, service });
      const res = await this._connectNow(service);
      return { ok: Boolean(res && res.ok), errorCode: res && res.errorCode };
    }
    // "Procurar celular": varredura imediata.
    await this._scanNow();
    return { ok: true };
  }

  async _scanNow() {
    this._discovery.misses = 0;
    this._discovery.active = true;
    const state = this.sm.getState();
    let stdout = '';
    try {
      stdout = await this.adb.mdnsServices();
    } catch {
      return;
    }
    const services = parseMdnsServices(stdout || '');
    const picked = pickServices(services, this._config.device.lastHost);
    this._discovery.services = [picked.pairing, picked.connect, picked.legacy].filter(Boolean);
    this._discovery.lastScanAt = new Date(this.clock()).toISOString();
    this._lastService = picked.connect || picked.pairing;
    if (state === 'DESCONECTADO' || state === 'DESCOBERTO') {
      if (picked.connect) {
        const ev = state === 'DESCONECTADO' ? 'SERVICE_FOUND' : 'USER_CONNECT';
        const res = this._transition(ev, { connect: true, service: picked.connect });
        if (res.changed) await this._connectNow(picked.connect);
      } else if (picked.pairing) {
        if (state === 'DESCONECTADO') this._transition('SERVICE_FOUND', { connect: false, service: picked.pairing });
      } else if (state === 'DESCOBERTO') {
        this._transition('SCAN_EMPTY', { misses: 2 });
      }
    }
    this._emitState();
  }

  async requestPair(args = {}) {
    const code = args.code;
    if (!/^\d{6}$/.test(String(code || ''))) return { ok: false, errorCode: 'E_PAIR_CODE' };
    let endpoint = args.endpoint || null;
    if (!endpoint && args.host && args.port) endpoint = `${args.host}:${args.port}`;
    if (!endpoint) {
      const pairingSvc = this._discovery.services.find((s) => s.type === 'pairing');
      if (pairingSvc) endpoint = `${pairingSvc.host}:${pairingSvc.port}`;
    }
    if (!endpoint || !isValidEndpoint(endpoint)) return { ok: false, errorCode: 'E_BAD_REQUEST' };
    if (!isValidHost(args.host || endpoint.split(':')[0])) return { ok: false, errorCode: 'E_BAD_REQUEST' };

    if (this.sm.getState() !== 'PAREANDO') {
      this._transition('USER_PAIR', {});
    }
    if (this.sm.getState() !== 'PAREANDO') {
      this._transition('FATAL', { code: 'E_BAD_REQUEST' });
      return { ok: false, errorCode: 'E_BAD_REQUEST' };
    }
    this._pairing = { endpoint, busy: true };
    this._emitState();

    const connectSvc = this._discovery.services.find((s) => s.type === 'connect');
    const connectEndpoint = args.connectEndpoint || (connectSvc ? `${connectSvc.host}:${connectSvc.port}` : null);
    let result;
    try {
      result = await pairAndConnect({ adb: this.adb }, { pairingEndpoint: endpoint, connectEndpoint, code });
    } catch {
      result = { ok: false, errorCode: 'E_PAIR_FAILED' };
    }
    this._pairing = null;

    if (!result.ok) {
      if (result.errorCode === 'E_PAIR_CODE') {
        const res = this._transition('PAIR_FAIL', { reason: 'code_invalid' });
        return { ok: false, errorCode: res.state === 'ERRO' ? 'E_PAIR_FAILED' : 'E_PAIR_CODE' };
      }
      if (result.errorCode === 'E_CONNECT_FAILED') {
        this._transition('PAIR_FAIL', { reason: 'unreachable' });
        return { ok: false, errorCode: 'E_CONNECT_FAILED' };
      }
      this._transition('PAIR_FAIL', { reason: 'expired' });
      return { ok: false, errorCode: result.errorCode || 'E_PAIR_FAILED' };
    }

    this._transition('PAIR_OK', {});
    await this._onConnected(result.serial, connectSvc || null);
    return { ok: true, serial: result.serial };
  }

  async requestManualEndpoint({ host, port } = {}) {
    if (!isValidHost(host) || !isValidPort(port)) return { ok: false, errorCode: 'E_BAD_REQUEST' };
    const svc = { name: '', host, port: Number(port) };
    this._manualService = svc;
    const res = this._transition('USER_MANUAL_ENDPOINT', {});
    if (!res.changed && this.sm.getState() !== 'RECONEXIONANDO') {
      // Estado atual não suporta; força via USER_CANCEL e tenta de novo.
      this._transition('USER_CANCEL', {});
      this._transition('USER_MANUAL_ENDPOINT', {});
    }
    this._clearTimer('discovery');
    const result = await this._connectNow(svc);
    if (result.ok) {
      this._config.device.lastHost = host;
      this._applyConfig();
      this._manualService = null;
      return { ok: true, serial: result.serial };
    }
    return { ok: false, errorCode: result.errorCode || 'E_CONNECT_FAILED' };
  }

  async requestStartMirror() {
    if (this.sm.getState() !== 'CONECTADO') return { ok: false, errorCode: 'E_BAD_REQUEST' };
    const res = this._transition('USER_START_MIRROR', {});
    if (res.changed && res.effects.includes('START_SCRCPY')) {
      await this._startScrcpy();
      return { ok: true };
    }
    return { ok: false, errorCode: 'E_BAD_REQUEST' };
  }

  async _startScrcpy() {
    if (!this._device || !this._config) return;
    if (!this._device.androidSdk) await this._loadDeviceInfo(this._device.serial);
    this._scrcpyLines = [];
    const audio = {
      preference: this._audioFallback.noAudio ? 'none' : this._config.mirror.audioSource,
      keepAudioOnPhone: this._config.mirror.keepAudioOnPhone,
      codec: this._audioFallback.codec || this._config.mirror.audioCodec,
    };
    const sdk = this._device.androidSdk || 0;
    if (sdk < 30) this._addWarning('AUDIO_DISABLED');
    this._mirrorStopping = false;
    try {
      await this.runner.start({
        serial: this._device.serial,
        sdk,
        audio,
        video: { maxSize: this._config.mirror.maxSize, bitRate: this._config.mirror.videoBitRate },
        windowTitle: this._config.mirror.windowTitle,
      });
      this._setScrcpyInfo();
      this._emitState();
    } catch {
      this._transition('FATAL', { code: 'E_SCRCPY_MISSING' });
    }
  }

  async _handleScrcpyFailure(info) {
    const classification = classifyScrcpyFailure(this._scrcpyLines);
    const triedSource = this._audioFallback.source;
    const triedCodec = this._audioFallback.codec;
    if (classification === 'audio_opus' && triedCodec !== 'aac') {
      this._audioFallback.codec = 'aac';
      this._log('warn', 'Áudio opus falhou; tentando AAC');
      await this._restartScrcpy();
      return;
    }
    if (classification === 'audio_capture' && triedSource !== 'output' && this._chooseAudioSource() === 'playback') {
      this._audioFallback.source = 'output';
      this._log('warn', 'Captura playback falhou; tentando saída do celular');
      await this._restartScrcpy();
      return;
    }
    if (classification !== 'none' && !this._audioFallback.noAudio) {
      this._audioFallback.noAudio = true;
      this._addWarning('AUDIO_DISABLED');
      this._log('warn', AUX.warnings.audioFallback);
      await this._restartScrcpy();
      return;
    }
    void info;
    const res = this._transition('SCRCPY_EXIT', { autoReconnect: this._config.mirror.autoReconnect });
    if (res.effects.includes('STOP_SCRCPY')) await this._stopRunnerSafe();
    if (res.state === 'RECONEXIONANDO') this._scheduleRetryAfterLost();
  }

  async _restartScrcpy() {
    try {
      await this.runner.stop();
    } catch {
      /* ignore */
    }
    this._scrcpy = null;
    if (this.sm.getState() === 'TRANSMITINDO') await this._startScrcpy();
  }

  _scheduleRetryAfterLost() {
    this._scheduleRetry();
  }

  async requestStopMirror() {
    if (this.sm.getState() !== 'TRANSMITINDO') return { ok: true };
    this._mirrorStopping = true;
    const res = this._transition('USER_STOP_MIRROR', {});
    if (res.effects.includes('STOP_SCRCPY')) await this._stopRunnerSafe();
    this._mirrorStopping = false;
    this._audioFallback = { source: null, codec: null, noAudio: false };
    this._clearTimer('autoStart');
    return { ok: true };
  }

  async requestDisconnect() {
    this._manualService = null;
    this._transition('USER_DISCONNECT', {});
    this._clearTimer('retry');
    this._clearTimer('autoStart');
    this._device = null;
    this._scrcpy = null;
    this._pairing = null;
    this._clearError();
    this._discovery.misses = 0;
    if (this._config.ui.autoDiscover !== false) this._discovery.active = true;
    this._scheduleDiscovery();
    this._emitState(true);
    return { ok: true };
  }

  async requestRetry() {
    const res = this._transition('USER_RETRY', {});
    if (res.changed && res.effects.includes('CONNECT_NOW')) {
      await this._connectNow(null);
      return { ok: true };
    }
    return { ok: false, errorCode: this._error ? this._error.code : 'E_BAD_REQUEST' };
  }

  async requestStop() {
    const effects = this.sm.send('USER_STOP', {});
    void effects;
    this._clearAllTimers();
    this._discovery.active = false;
    await this._stopRunnerSafe();
    this._manualService = null;
    this._device = null;
    this._pairing = null;
    this._retryAt = 0;
    this._retryMaxMs = 0;
    this._emitState(true);
    return { ok: true };
  }

  async installCompanion() {
    const state = this.sm.getState();
    if ((state !== 'CONECTADO' && state !== 'TRANSMITINDO') || !this._device) {
      return { ok: false, installed: false, granted: false, errorCode: 'E_BAD_REQUEST', log: '' };
    }
    const apkPath = this.paths.apkPath;
    if (!apkPath || !fs.existsSync(apkPath)) {
      const e = ERRORS.E_APK_MISSING;
      this._setError('E_APK_MISSING');
      this._emitState();
      return { ok: false, installed: false, granted: false, errorCode: e.code, log: '' };
    }
    const serial = this._device.serial;
    const pkg = this._config.companion.packageName;
    const logs = [];
    const installRes = await this.adb.install(serial, apkPath);
    logs.push(installRes.message || '');
    if (!installRes.ok) {
      this._setError('E_INSTALL_FAILED');
      this._emitState();
      return { ok: false, installed: false, granted: false, errorCode: 'E_INSTALL_FAILED', log: logs.join('\n') };
    }
    this._companion.installed = true;
    const grant = await this.adb.shell(serial, ['pm', 'grant', pkg, 'android.permission.WRITE_SECURE_SETTINGS']);
    logs.push(`${grant.stdout || ''}${grant.stderr || ''}`.trim());
    const dump = await this.adb.shell(serial, ['dumpsys', 'package', pkg]);
    const dumpText = `${dump.stdout || ''}${dump.stderr || ''}`;
    logs.push(dumpText.trim());
    const granted = /WRITE_SECURE_SETTINGS:\s*granted=true/i.test(dumpText);
    this._companion.permissionGranted = granted;
    if (!granted) {
      this._setError('E_GRANT_FAILED');
      this._emitState();
      return { ok: false, installed: true, granted: false, errorCode: 'E_GRANT_FAILED', log: logs.join('\n') };
    }
    this._clearError();
    this._emitState();
    return { ok: true, installed: true, granted: true, log: logs.join('\n') };
  }

  updateConfig(patch) {
    if (this.store && typeof this.store.applyPatch === 'function') {
      this._config = this.store.applyPatch(patch);
      if (typeof this.store.save === 'function') this._config = this.store.save(this._config) || this._config;
    } else {
      this._config = configStoreModule.applyPatch(this._config, patch);
    }
    this._companion.packageName = this._config.companion.packageName;
    this.sm = createStateMachine({ maxAttempts: this._config.connection.maxAttempts });
    this._emitState();
    return this._config;
  }

  async shutdown() {
    this._clearAllTimers();
    this._discovery.active = false;
    await this._stopRunnerSafe();
    if (this.logger && typeof this.logger.flush === 'function') this.logger.flush();
  }
}

module.exports = { Orchestrator, FATAL_CODES };

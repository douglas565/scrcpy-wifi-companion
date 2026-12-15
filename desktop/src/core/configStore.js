'use strict';

const fs = require('node:fs');
const path = require('node:path');

/** Schema de configuração (SPEC §3.7). */
const DEFAULT_CONFIG = Object.freeze({
  schemaVersion: 1,
  connection: {
    adbPort: 5038,
    mdnsPollMs: 3000,
    connectTimeoutMs: 15000,
    pairTimeoutMs: 30000,
    maxAttempts: 12,
  },
  device: { lastSerial: null, lastHost: null, lastModel: null },
  mirror: {
    autoStart: true,
    autoReconnect: true,
    resumeAfterReconnect: true,
    maxSize: 1024,
    videoBitRate: '8M',
    audioSource: 'auto',
    keepAudioOnPhone: false,
    audioCodec: 'auto',
    windowTitle: 'Celular',
  },
  ui: {
    theme: 'system',
    autoDiscover: true,
    window: { width: 480, height: 760 },
    logOpen: false,
  },
  companion: { packageName: 'com.douglas565.scrcpywifi' },
});

const THEMES = ['system', 'light', 'dark'];
const AUDIO_SOURCES = ['auto', 'playback', 'output', 'none'];
const AUDIO_CODECS = ['auto', 'opus', 'aac'];
const MAX_SIZES = [0, 800, 1024, 1280, 1600];
const BIT_RATES = ['4M', '8M', '12M'];
const FORBIDDEN_KEYS = new Set(['code', 'pin', 'token', 'password', 'secret', 'pairingCode']);

function clone(obj) {
  return JSON.parse(JSON.stringify(obj));
}

function isInt(v) {
  return typeof v === 'number' && Number.isInteger(v);
}

function intIn(v, min, max) {
  return isInt(v) && v >= min && v <= max;
}

function mergeConfig(base, input) {
  const out = clone(base);
  if (!input || typeof input !== 'object') return out;

  // connection
  const c = input.connection;
  if (c && typeof c === 'object') {
    if (intIn(c.adbPort, 1024, 65535)) out.connection.adbPort = c.adbPort;
    if (intIn(c.mdnsPollMs, 500, 60000)) out.connection.mdnsPollMs = c.mdnsPollMs;
    if (intIn(c.connectTimeoutMs, 1000, 120000)) out.connection.connectTimeoutMs = c.connectTimeoutMs;
    if (intIn(c.pairTimeoutMs, 1000, 120000)) out.connection.pairTimeoutMs = c.pairTimeoutMs;
    if (intIn(c.maxAttempts, 1, 30)) out.connection.maxAttempts = c.maxAttempts;
  }

  // device
  const d = input.device;
  if (d && typeof d === 'object') {
    if (typeof d.lastSerial === 'string' && d.lastSerial.length <= 200) out.device.lastSerial = d.lastSerial;
    else if (d.lastSerial === null) out.device.lastSerial = null;
    if (typeof d.lastHost === 'string' && d.lastHost.length <= 200) out.device.lastHost = d.lastHost;
    else if (d.lastHost === null) out.device.lastHost = null;
    if (typeof d.lastModel === 'string' && d.lastModel.length <= 100) out.device.lastModel = d.lastModel;
    else if (d.lastModel === null) out.device.lastModel = null;
  }

  // mirror
  const m = input.mirror;
  if (m && typeof m === 'object') {
    for (const key of ['autoStart', 'autoReconnect', 'resumeAfterReconnect', 'keepAudioOnPhone']) {
      if (typeof m[key] === 'boolean') out.mirror[key] = m[key];
    }
    if (MAX_SIZES.includes(m.maxSize)) out.mirror.maxSize = m.maxSize;
    if (BIT_RATES.includes(m.videoBitRate)) out.mirror.videoBitRate = m.videoBitRate;
    if (AUDIO_SOURCES.includes(m.audioSource)) out.mirror.audioSource = m.audioSource;
    if (AUDIO_CODECS.includes(m.audioCodec)) out.mirror.audioCodec = m.audioCodec;
    if (typeof m.windowTitle === 'string' && m.windowTitle.trim().length > 0 && m.windowTitle.length <= 100) {
      out.mirror.windowTitle = m.windowTitle;
    }
  }

  // ui
  const u = input.ui;
  if (u && typeof u === 'object') {
    if (THEMES.includes(u.theme)) out.ui.theme = u.theme;
    if (typeof u.autoDiscover === 'boolean') out.ui.autoDiscover = u.autoDiscover;
    if (typeof u.logOpen === 'boolean') out.ui.logOpen = u.logOpen;
    const w = u.window;
    if (w && typeof w === 'object') {
      if (isInt(w.width) && w.width >= 420 && w.width <= 4096) out.ui.window.width = w.width;
      if (isInt(w.height) && w.height >= 640 && w.height <= 4096) out.ui.window.height = w.height;
    }
  }

  // companion
  const comp = input.companion;
  if (comp && typeof comp === 'object') {
    if (typeof comp.packageName === 'string' && comp.packageName.length > 0 && comp.packageName.length <= 200) {
      out.companion.packageName = comp.packageName;
    }
  }

  // Nunca persiste chaves proibidas (guarda explícita mesmo que venham no objeto base).
  for (const section of Object.values(out)) {
    if (section && typeof section === 'object' && !Array.isArray(section)) {
      for (const key of Object.keys(section)) {
        if (FORBIDDEN_KEYS.has(key)) delete section[key];
      }
    }
  }
  return out;
}

function applyPatch(config, patch) {
  const base = config && typeof config === 'object' ? config : DEFAULT_CONFIG;
  return mergeConfig(base, patch);
}

function loadConfig(filePath) {
  try {
    const raw = fs.readFileSync(filePath, 'utf8');
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      throw new Error('config inválida');
    }
    return { config: mergeConfig(DEFAULT_CONFIG, parsed), recovered: false };
  } catch (err) {
    if (err && err.code === 'ENOENT') {
      return { config: clone(DEFAULT_CONFIG), recovered: false };
    }
    // JSON corrompido ou inválido → backup + defaults.
    try {
      if (fs.existsSync(filePath)) {
        const backup = `${filePath}.corrupt-${Date.now()}.json`;
        fs.renameSync(filePath, backup);
      }
    } catch {
      /* ignore */
    }
    return { config: clone(DEFAULT_CONFIG), recovered: true };
  }
}

function saveConfig(filePath, config) {
  const safe = mergeConfig(DEFAULT_CONFIG, config || {});
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const tmp = `${filePath}.tmp`;
  fs.writeFileSync(tmp, `${JSON.stringify(safe, null, 2)}\n`, 'utf8');
  fs.renameSync(tmp, filePath);
  return safe;
}

/** Fábrica opcional para o Orchestrator. */
function createConfigStore(filePath) {
  let state = loadConfig(filePath);
  return {
    filePath,
    get recovered() {
      return state.recovered;
    },
    getConfig() {
      return state.config;
    },
    load() {
      state = loadConfig(filePath);
      return state;
    },
    save(config) {
      state = { config: saveConfig(filePath, config || state.config), recovered: false };
      return state.config;
    },
    applyPatch(patch) {
      state = { config: applyPatch(state.config, patch), recovered: state.recovered };
      return state.config;
    },
  };
}

module.exports = {
  DEFAULT_CONFIG,
  loadConfig,
  saveConfig,
  applyPatch,
  createConfigStore,
  mergeConfig,
};

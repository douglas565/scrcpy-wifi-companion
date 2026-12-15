'use strict';

// F3 (SPEC §3.7): schema de configuração, defaults, loadConfig/saveConfig/applyPatch.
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

module.exports = {
  DEFAULT_CONFIG,
  loadConfig() {
    throw new Error('configStore.loadConfig: implementação prevista para a F3');
  },
  saveConfig() {
    throw new Error('configStore.saveConfig: implementação prevista para a F3');
  },
  applyPatch() {
    throw new Error('configStore.applyPatch: implementação prevista para a F3');
  },
};

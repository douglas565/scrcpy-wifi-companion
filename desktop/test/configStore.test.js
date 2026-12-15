'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { DEFAULT_CONFIG, loadConfig, saveConfig, applyPatch, createConfigStore } = require('../src/core/configStore');

function tmpFile() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'config-test-'));
  return path.join(dir, 'config.json');
}

test('configStore: defaults completos', () => {
  assert.equal(DEFAULT_CONFIG.schemaVersion, 1);
  assert.equal(DEFAULT_CONFIG.connection.adbPort, 5038);
  assert.equal(DEFAULT_CONFIG.mirror.autoStart, true);
  assert.equal(DEFAULT_CONFIG.ui.window.width, 480);
  assert.equal(DEFAULT_CONFIG.companion.packageName, 'com.douglas565.scrcpywifi');
});

test('configStore: loadConfig inexistente → defaults recovered false', () => {
  const file = tmpFile();
  const { config, recovered } = loadConfig(file);
  assert.equal(recovered, false);
  assert.deepEqual(config, DEFAULT_CONFIG);
});

test('configStore: saveConfig atômico e loadConfig preserva merge', () => {
  const file = tmpFile();
  saveConfig(file, { connection: { maxAttempts: 7 } });
  assert.equal(fs.existsSync(`${file}.tmp`), false);
  const raw = JSON.parse(fs.readFileSync(file, 'utf8'));
  assert.equal(raw.connection.maxAttempts, 7);
  assert.equal(raw.mirror.autoStart, true);
  const { config, recovered } = loadConfig(file);
  assert.equal(recovered, false);
  assert.equal(config.connection.maxAttempts, 7);
});

test('configStore: JSON corrompido → backup .corrupt-* + defaults recovered true', () => {
  const file = tmpFile();
  fs.writeFileSync(file, '{isso não é json');
  const { config, recovered } = loadConfig(file);
  assert.equal(recovered, true);
  assert.deepEqual(config, DEFAULT_CONFIG);
  const files = fs.readdirSync(path.dirname(file));
  assert.ok(files.some((f) => f.includes('config.json.corrupt-')));
  assert.equal(fs.existsSync(file), false);
});

test('configStore: applyPatch ignora chaves desconhecidas e valores inválidos', () => {
  const next = applyPatch(DEFAULT_CONFIG, {
    connection: { adbPort: 80, maxAttempts: 99, foo: 'bar' },
    mirror: { maxSize: 999, videoBitRate: '2M', audioSource: 'bluetooth', audioCodec: 'pcm', autoStart: 'sim' },
    ui: { theme: 'neon', window: { width: 300, height: 500 } },
    unknown: { a: 1 },
    code: '123456',
    pin: '999999',
  });
  assert.equal(next.connection.adbPort, DEFAULT_CONFIG.connection.adbPort);
  assert.equal(next.connection.maxAttempts, DEFAULT_CONFIG.connection.maxAttempts);
  assert.equal(next.connection.foo, undefined);
  assert.equal(next.mirror.maxSize, DEFAULT_CONFIG.mirror.maxSize);
  assert.equal(next.mirror.videoBitRate, DEFAULT_CONFIG.mirror.videoBitRate);
  assert.equal(next.mirror.audioSource, DEFAULT_CONFIG.mirror.audioSource);
  assert.equal(next.mirror.audioCodec, DEFAULT_CONFIG.mirror.audioCodec);
  assert.equal(next.mirror.autoStart, DEFAULT_CONFIG.mirror.autoStart);
  assert.equal(next.ui.theme, DEFAULT_CONFIG.ui.theme);
  assert.equal(next.ui.window.width, 480);
  assert.equal(next.ui.window.height, 760);
  assert.equal(next.unknown, undefined);
  assert.equal('code' in next, false);
  assert.equal('pin' in next, false);
});

test('configStore: applyPatch aceita valores válidos', () => {
  const next = applyPatch(DEFAULT_CONFIG, {
    connection: { adbPort: 5040, mdnsPollMs: 2000, maxAttempts: 20 },
    device: { lastSerial: 'abc', lastHost: '192.168.0.23', lastModel: 'Pixel_8' },
    mirror: { autoStart: false, autoReconnect: false, resumeAfterReconnect: false, maxSize: 1280, videoBitRate: '12M', audioSource: 'playback', keepAudioOnPhone: true, audioCodec: 'aac', windowTitle: 'Meu Celular' },
    ui: { theme: 'dark', autoDiscover: false, window: { width: 1024, height: 768 }, logOpen: true },
    companion: { packageName: 'com.x' },
  });
  assert.equal(next.connection.adbPort, 5040);
  assert.equal(next.connection.mdnsPollMs, 2000);
  assert.equal(next.connection.maxAttempts, 20);
  assert.equal(next.device.lastSerial, 'abc');
  assert.equal(next.mirror.autoStart, false);
  assert.equal(next.mirror.maxSize, 1280);
  assert.equal(next.mirror.videoBitRate, '12M');
  assert.equal(next.mirror.audioSource, 'playback');
  assert.equal(next.mirror.keepAudioOnPhone, true);
  assert.equal(next.mirror.audioCodec, 'aac');
  assert.equal(next.mirror.windowTitle, 'Meu Celular');
  assert.equal(next.ui.theme, 'dark');
  assert.equal(next.ui.autoDiscover, false);
  assert.equal(next.ui.window.width, 1024);
  assert.equal(next.ui.logOpen, true);
  assert.equal(next.companion.packageName, 'com.x');
});

test('configStore: applyPatch com nulls em device e patch inválido', () => {
  const base = applyPatch(DEFAULT_CONFIG, { device: { lastSerial: 'abc', lastHost: 'h', lastModel: 'm' } });
  const next = applyPatch(base, { device: { lastSerial: null, lastHost: null, lastModel: null } });
  assert.equal(next.device.lastSerial, null);
  assert.equal(next.device.lastHost, null);
  assert.equal(next.device.lastModel, null);
  assert.deepEqual(applyPatch(DEFAULT_CONFIG, null), DEFAULT_CONFIG);
  assert.deepEqual(applyPatch(DEFAULT_CONFIG, 'string'), DEFAULT_CONFIG);
});

test('configStore: createConfigStore fábrica', () => {
  const file = tmpFile();
  const store = createConfigStore(file);
  assert.equal(store.recovered, false);
  let cfg = store.getConfig();
  assert.equal(cfg.connection.maxAttempts, 12);
  cfg = store.applyPatch({ connection: { maxAttempts: 4 } });
  assert.equal(cfg.connection.maxAttempts, 4);
  store.save();
  const reloaded = createConfigStore(file);
  assert.equal(reloaded.getConfig().connection.maxAttempts, 4);
  assert.equal(reloaded.load().config.connection.maxAttempts, 4);
});

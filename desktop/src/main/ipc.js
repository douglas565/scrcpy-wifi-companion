'use strict';

const fs = require('node:fs');
const { ipcMain, shell, clipboard } = require('electron');
const { getPaths, buildAdbEnv, pickAdbPort, getVendorBinaries } = require('./env');
const { AdbClient } = require('../core/adb');
const { ScrcpyRunner } = require('../core/scrcpyRunner');
const { createConfigStore } = require('../core/configStore');
const { createLogger } = require('../core/logger');
const { Orchestrator } = require('../core/orchestrator');
const { sanitize } = require('../core/sanitize');

const ALLOWED_EXTERNAL = new Set([
  'https://github.com/Genymobile/scrcpy',
  'https://github.com/douglas565/scrcpy-wifi-companion',
]);

let globalOrchestrator = null;
let globalLogger = null;
let globalStore = null;

async function registerIpc({ paths, pkg, scrcpyVersion, adbVersion }, mainWindowGetter) {
  const store = createConfigStore(paths.configFile);
  globalStore = store;
  const config = store.getConfig();
  const logger = createLogger({ dir: paths.logsDir });
  globalLogger = logger;

  let binaries;
  try {
    binaries = getVendorBinaries(paths.vendorDir);
  } catch (err) {
    logger.error('Binários ausentes', err && err.message);
    binaries = { adb: '', scrcpy: '', server: '' };
  }

  let adbPort = 5038;
  try {
    adbPort = await pickAdbPort(config.connection.adbPort);
  } catch (err) {
    logger.warn('Porta ADB ocupada, usando fallback', err && err.message);
  }

  const env = buildAdbEnv({ userData: paths.userData, adbPort, vendorDir: paths.vendorDir });

  const adb = new AdbClient({ adbPath: binaries.adb, env });
  const runner = new ScrcpyRunner({ scrcpyPath: binaries.scrcpy, env, logger });

  const orchestrator = new Orchestrator({ adb, runner, store, logger, paths, config });
  globalOrchestrator = orchestrator;

  orchestrator.on('state', (snapshot) => {
    const win = typeof mainWindowGetter === 'function' ? mainWindowGetter() : null;
    if (win && !win.isDestroyed() && win.webContents) {
      win.webContents.send('state:update', snapshot);
    }
  });

  // Inicializa o orchestrator assincronamente.
  orchestrator.init().catch((err) => {
    logger.error('Orchestrator init falhou', err && err.message);
  });

  ipcMain.handle('app:bootstrap', async () => ({
    snapshot: orchestrator.getSnapshot(),
    config: store.getConfig(),
    versions: {
      app: pkg.version,
      scrcpy: scrcpyVersion,
      adb: adbVersion,
      electron: process.versions.electron || 'dev',
    },
    platform: process.platform,
    apkAvailable: fs.existsSync(paths.apkPath),
  }));

  ipcMain.handle('app:scan', (_event, active) => {
    return orchestrator.setDiscovery(Boolean(active));
  });

  ipcMain.handle('app:pair', (_event, payload) => {
    if (!payload || typeof payload !== 'object') return { ok: false, errorCode: 'E_BAD_REQUEST' };
    return orchestrator.requestPair(payload);
  });

  ipcMain.handle('app:connect', (_event, serial) => {
    return orchestrator.requestConnect(serial ? { name: String(serial), host: '', port: 0 } : null);
  });

  ipcMain.handle('app:connect-manual', (_event, payload) => {
    if (!payload || typeof payload !== 'object') return { ok: false, errorCode: 'E_BAD_REQUEST' };
    const { host, port } = payload;
    return orchestrator.requestManualEndpoint({ host, port });
  });

  ipcMain.handle('app:start-mirror', () => {
    return orchestrator.requestStartMirror();
  });

  ipcMain.handle('app:stop-mirror', () => {
    return orchestrator.requestStopMirror();
  });

  ipcMain.handle('app:disconnect', () => {
    return orchestrator.requestDisconnect();
  });

  ipcMain.handle('app:retry', () => {
    return orchestrator.requestRetry();
  });

  ipcMain.handle('app:stop', () => {
    return orchestrator.requestStop();
  });

  ipcMain.handle('app:install-companion', () => {
    return orchestrator.installCompanion();
  });

  ipcMain.handle('app:save-settings', (_event, patch) => {
    if (!patch || typeof patch !== 'object') return store.getConfig();
    return orchestrator.updateConfig(patch);
  });

  ipcMain.handle('app:open-path', (_event, target) => {
    if (target === 'logs') return shell.openPath(paths.logsDir);
    if (target === 'repo') return shell.openPath(paths.userData);
    return undefined;
  });

  ipcMain.handle('app:copy-diagnostics', () => {
    const snap = orchestrator.getSnapshot();
    const lines = [
      `=== Scrcpy Wi-Fi Companion Diagnostics ===`,
      `State: ${snap.state} (since ${snap.since})`,
      `Device: ${snap.device ? JSON.stringify(snap.device) : 'none'}`,
      `Warnings: ${snap.warnings.join(', ') || 'none'}`,
      `Error: ${snap.error ? snap.error.code : 'none'}`,
      `--- Recent Logs ---`,
      ...(snap.logs || []).map((l) => `[${l.ts}] ${l.level.toUpperCase()} [${l.module}] ${sanitize(l.msg)}`),
    ];
    const text = sanitize(lines.join('\n'));
    clipboard.writeText(text);
    return text;
  });

  ipcMain.handle('app:open-external', (_event, url) => {
    if (typeof url !== 'string' || !ALLOWED_EXTERNAL.has(url)) return;
    return shell.openExternal(url);
  });
}

module.exports = { registerIpc, ALLOWED_EXTERNAL, globalOrchestrator, globalLogger, globalStore };

'use strict';

const fs = require('node:fs');
const { ipcMain, shell } = require('electron');

const ALLOWED_EXTERNAL = new Set([
  'https://github.com/Genymobile/scrcpy',
  'https://github.com/douglas565/scrcpy-wifi-companion',
]);

// Canais cujos handlers completos chegam na F3 (orchestrator/IPC). Na F1 respondem E_NOT_IMPLEMENTED.
const PENDING_CHANNELS = [
  'app:scan',
  'app:pair',
  'app:connect',
  'app:connect-manual',
  'app:start-mirror',
  'app:stop-mirror',
  'app:disconnect',
  'app:retry',
  'app:stop',
  'app:install-companion',
  'app:save-settings',
  'app:copy-diagnostics',
];

function registerIpc({ paths, pkg, scrcpyVersion, adbVersion }) {
  ipcMain.handle('app:bootstrap', () => ({
    snapshot: null,
    config: null,
    versions: {
      app: pkg.version,
      scrcpy: scrcpyVersion,
      adb: adbVersion,
      electron: process.versions.electron || 'dev',
    },
    platform: process.platform,
    apkAvailable: fs.existsSync(paths.apkPath),
  }));

  ipcMain.handle('app:open-path', (_event, target) => {
    if (target === 'logs') return shell.openPath(paths.logsDir);
    if (target === 'repo') return shell.openPath(paths.userData);
    return undefined;
  });

  ipcMain.handle('app:open-external', (_event, url) => {
    if (typeof url !== 'string' || !ALLOWED_EXTERNAL.has(url)) return;
    return shell.openExternal(url);
  });

  for (const channel of PENDING_CHANNELS) {
    ipcMain.handle(channel, () => ({ ok: false, errorCode: 'E_NOT_IMPLEMENTED' }));
  }
}

module.exports = { registerIpc, ALLOWED_EXTERNAL, PENDING_CHANNELS };

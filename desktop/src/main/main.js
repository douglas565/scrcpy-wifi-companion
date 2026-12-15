'use strict';

const path = require('node:path');
const { app, BrowserWindow, Menu, shell, dialog } = require('electron');
const pkg = require('../../package.json');
const { getPaths } = require('./env');
const { registerIpc } = require('./ipc');
const { createMainWindow } = require('./window');
const { createConfigStore } = require('../core/configStore');
const { runSmoke } = require('./smoke');

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  // SPEC §3.7: config em %APPDATA%\ScrcpyWifiCompanion\config.json
  app.setPath('userData', path.join(app.getPath('appData'), 'ScrcpyWifiCompanion'));

  let mainWindow = null;

  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });

  app.whenReady().then(async () => {
    const paths = getPaths(app);
    const store = createConfigStore(paths.configFile);
    const config = store.getConfig();

    await registerIpc(
      { paths, pkg, scrcpyVersion: '5.1', adbVersion: '37.0.4' },
      () => mainWindow,
    );

    const menu = Menu.buildFromTemplate([
      {
        label: 'Aplicativo',
        submenu: [
          {
            label: 'Sobre',
            click: () => {
              dialog.showMessageBox(mainWindow, {
                type: 'info',
                title: 'Sobre',
                message: 'Scrcpy Wi-Fi Companion',
                detail: `Versão ${pkg.version} · scrcpy 5.1 · adb 37.0.4 · Electron ${process.versions.electron || 'dev'}`,
              });
            },
          },
          { label: 'Abrir logs', click: () => shell.openPath(paths.logsDir) },
          { type: 'separator' },
          { label: 'Sair', click: () => app.quit() },
        ],
      },
    ]);
    Menu.setApplicationMenu(menu);

    const iconPath = path.join(__dirname, '..', '..', 'resources', 'icon.ico');
    mainWindow = createMainWindow({
      width: config.ui.window.width,
      height: config.ui.window.height,
      iconPath,
      store,
    });

    if (process.env.COMPANION_SMOKE === '1') {
      mainWindow.webContents.once('did-finish-load', () => {
        const outDir = path.resolve(__dirname, '..', '..', '..', 'docs', 'ui', 'screenshots');
        runSmoke(mainWindow, outDir)
          .then(() => app.quit())
          .catch((err) => {
            console.error('[smoke] erro', err);
            app.quit();
          });
      });
    }

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) {
        mainWindow = createMainWindow({
          width: config.ui.window.width,
          height: config.ui.window.height,
          iconPath,
          store,
        });
      }
    });
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit();
  });
}

'use strict';

const path = require('node:path');
const { app, BrowserWindow, Menu, shell, dialog } = require('electron');
const pkg = require('../../package.json');
const { getPaths } = require('./env');
const { registerIpc } = require('./ipc');
const { createMainWindow } = require('./window');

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

  app.whenReady().then(() => {
    const paths = getPaths(app);
    registerIpc({ paths, pkg, scrcpyVersion: '5.1', adbVersion: '37.0.4' });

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

    mainWindow = createMainWindow({
      iconPath: path.join(__dirname, '..', '..', 'resources', 'icon.ico'),
    });

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) {
        mainWindow = createMainWindow({
          iconPath: path.join(__dirname, '..', '..', 'resources', 'icon.ico'),
        });
      }
    });
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit();
  });
}

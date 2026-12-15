'use strict';

const path = require('node:path');
const { BrowserWindow } = require('electron');

/** Janela principal com as garantias de segurança da SPEC §3.5/3.6. */
function createMainWindow({ width = 480, height = 760, iconPath, store } = {}) {
  const win = new BrowserWindow({
    width: Math.max(420, Number(width) || 480),
    height: Math.max(640, Number(height) || 760),
    minWidth: 420,
    minHeight: 640,
    backgroundColor: '#0A1220',
    show: false,
    autoHideMenuBar: true,
    title: 'Scrcpy Wi-Fi Companion',
    icon: iconPath,
    webPreferences: {
      preload: path.join(__dirname, '..', 'preload', 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
      allowRunningInsecureContent: false,
    },
  });

  win.once('ready-to-show', () => win.show());
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', (event, url) => {
    if (!url.startsWith('file://')) event.preventDefault();
  });

  // Persistir dimensões (debounce 500 ms) respeitando os mínimos.
  let resizeTimer = null;
  win.on('resize', () => {
    if (!store) return;
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      if (win.isDestroyed()) return;
      const [w, h] = win.getSize();
      store.applyPatch({ ui: { window: { width: Math.max(420, w), height: Math.max(640, h) } } });
      store.save();
    }, 500);
  });

  win.loadFile(path.join(__dirname, '..', 'renderer', 'index.html'));
  return win;
}

module.exports = { createMainWindow };

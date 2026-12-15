'use strict';

const { contextBridge, ipcRenderer } = require('electron');

/** Única ponte renderer→main (SPEC §3.4). */
const api = {
  bootstrap: () => ipcRenderer.invoke('app:bootstrap'),
  onState: (cb) => {
    const handler = (_event, snapshot) => cb(snapshot);
    ipcRenderer.on('state:update', handler);
    return () => ipcRenderer.removeListener('state:update', handler);
  },
  onLog: (cb) => {
    const handler = (_event, line) => cb(line);
    ipcRenderer.on('log:line', handler);
    return () => ipcRenderer.removeListener('log:line', handler);
  },
  scan: (active) => ipcRenderer.invoke('app:scan', Boolean(active)),
  pair: (payload) => ipcRenderer.invoke('app:pair', payload),
  connect: (serial) => ipcRenderer.invoke('app:connect', serial),
  connectManual: (payload) => ipcRenderer.invoke('app:connect-manual', payload),
  startMirror: () => ipcRenderer.invoke('app:start-mirror'),
  stopMirror: () => ipcRenderer.invoke('app:stop-mirror'),
  disconnect: () => ipcRenderer.invoke('app:disconnect'),
  retry: () => ipcRenderer.invoke('app:retry'),
  stop: () => ipcRenderer.invoke('app:stop'),
  installCompanion: () => ipcRenderer.invoke('app:install-companion'),
  saveSettings: (patch) => ipcRenderer.invoke('app:save-settings', patch),
  openPath: (target) => ipcRenderer.invoke('app:open-path', target),
  copyDiagnostics: () => ipcRenderer.invoke('app:copy-diagnostics'),
  openExternal: (url) => ipcRenderer.invoke('app:open-external', url),
};

contextBridge.exposeInMainWorld('companion', Object.freeze(api));

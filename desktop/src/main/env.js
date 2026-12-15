'use strict';

/** Caminhos e ambiente do desktop (SPEC §3.2). */
const path = require('node:path');
const fs = require('node:fs');
const net = require('node:net');

function getPaths(app) {
  const isPackaged = app.isPackaged;
  const desktopRoot = path.resolve(__dirname, '..', '..');
  const resourcesPath = process.resourcesPath;
  const userData = app.getPath('userData');
  return {
    userData,
    configFile: path.join(userData, 'config.json'),
    logsDir: path.join(userData, 'logs'),
    vendorDir: isPackaged
      ? path.join(resourcesPath, 'vendor', 'scrcpy')
      : path.join(desktopRoot, 'vendor', 'scrcpy-win64-v5.1'),
    apkPath: isPackaged
      ? path.join(resourcesPath, 'companion.apk')
      : path.join(desktopRoot, 'resources', 'companion.apk'),
    isPackaged,
  };
}

function buildAdbEnv({ userData, adbPort, vendorDir, baseEnv }) {
  const src = baseEnv || process.env;
  const env = { ...src };
  env.ANDROID_USER_HOME = path.join(userData, 'android');
  env.ANDROID_ADB_SERVER_PORT = String(adbPort);
  env.ADB_MDNS = '1';
  env.ADB_MDNS_OPENSCREEN = '0';
  const originalPath = src.PATH || src.Path || '';
  env.PATH = originalPath ? `${vendorDir}${path.delimiter}${originalPath}` : vendorDir;
  return env;
}

function isPortFree(port) {
  return new Promise((resolve) => {
    const srv = net.createServer();
    srv.once('error', () => resolve(false));
    srv.once('listening', () => srv.close(() => resolve(true)));
    srv.listen(port, '127.0.0.1');
  });
}

async function pickAdbPort(preferred) {
  const candidates = [...new Set([Number(preferred) || 5038, 5039, 5040])];
  for (const port of candidates) {
    if (await isPortFree(port)) return port;
  }
  const err = new Error('As portas do ADB estão ocupadas');
  err.code = 'E_ADB_PORT';
  throw err;
}

function getVendorBinaries(vendorDir) {
  const binaries = {
    adb: path.join(vendorDir, 'adb.exe'),
    scrcpy: path.join(vendorDir, 'scrcpy.exe'),
    server: path.join(vendorDir, 'scrcpy-server'),
  };
  if (!fs.existsSync(binaries.scrcpy)) {
    const err = new Error('scrcpy.exe ausente');
    err.code = 'E_SCRCPY_MISSING';
    throw err;
  }
  if (!fs.existsSync(binaries.adb)) {
    const err = new Error('adb.exe ausente');
    err.code = 'E_ADB_MISSING';
    throw err;
  }
  return binaries;
}

module.exports = { getPaths, buildAdbEnv, pickAdbPort, getVendorBinaries };

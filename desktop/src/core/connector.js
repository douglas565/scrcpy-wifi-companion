'use strict';

const { parseDevices, findTargetSerial, hasAmbiguousDevices } = require('./devicesParser');

async function readSdk(adb, serial) {
  try {
    const res = await adb.shell(serial, ['getprop', 'ro.build.version.sdk']);
    const raw = (res && res.stdout ? res.stdout : '').trim().split(/\s+/)[0];
    const n = Number(raw);
    return Number.isFinite(n) ? n : null;
  } catch {
    return null;
  }
}

/**
 * Garante que existe um device conectado (SPEC §3.3 connector):
 * (1) devices; (2) connect no serviço; (3) unauthorized → E_UNAUTHORIZED; (4) E_CONNECT_FAILED.
 * Antes de conectar, valida androidSdk >= 30 (E_ANDROID_OLD).
 */
async function ensureConnected({ adb }, { connectService = null, lastHost = null } = {}) {
  let devices = parseDevices(await adb.devices());
  let serial = findTargetSerial(devices, connectService);

  if (serial) {
    const sdk = await readSdk(adb, serial);
    if (sdk !== null && sdk < 30) return { ok: false, errorCode: 'E_ANDROID_OLD' };
    return { ok: true, serial };
  }

  if (connectService && connectService.host && connectService.port) {
    void lastHost;
    await adb.connect(`${connectService.host}:${connectService.port}`);
    devices = parseDevices(await adb.devices());
    serial = findTargetSerial(devices, connectService);
    if (serial) {
      const sdk = await readSdk(adb, serial);
      if (sdk !== null && sdk < 30) return { ok: false, errorCode: 'E_ANDROID_OLD' };
      return { ok: true, serial };
    }
  }

  if (devices.some((d) => d.state === 'unauthorized')) {
    return { ok: false, errorCode: 'E_UNAUTHORIZED' };
  }
  if (hasAmbiguousDevices(devices, connectService)) {
    return { ok: false, errorCode: 'E_DEVICE_BUSY' };
  }
  return { ok: false, errorCode: 'E_CONNECT_FAILED' };
}

module.exports = { ensureConnected };

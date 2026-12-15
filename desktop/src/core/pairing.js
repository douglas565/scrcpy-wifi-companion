'use strict';

const { parseDevices, findTargetSerial } = require('./devicesParser');

/** Validações e fluxo de pareamento (SPEC §3.3). */

const PAIR_CODE_RE = /^\d{6}$/;
const IPV4_RE = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/;
const HOSTNAME_RE = /^(?!-)[A-Za-z0-9-]{1,63}(?<!-)(\.(?!-)[A-Za-z0-9-]{1,63}(?<!-))*$/;

function isValidPairCode(code) {
  return typeof code === 'string' && PAIR_CODE_RE.test(code);
}

function isValidIpv4(host) {
  const m = IPV4_RE.exec(host);
  if (!m) return false;
  return [m[1], m[2], m[3], m[4]].every((part) => {
    if (part.length > 1 && part.startsWith('0')) return false;
    const n = Number(part);
    return Number.isInteger(n) && n >= 0 && n <= 255;
  });
}

function isValidHost(host) {
  if (typeof host !== 'string' || host.length === 0 || host.length > 253) return false;
  if (/\s/.test(host) || host.includes('/') || host.includes(':')) return false;
  if (isValidIpv4(host)) return true;
  if (!HOSTNAME_RE.test(host)) return false;
  const labels = host.split('.');
  const last = labels[labels.length - 1];
  if (/^\d+$/.test(last)) return false;
  return true;
}

function isValidPort(port) {
  if (typeof port === 'string') {
    if (!/^\d{1,5}$/.test(port)) return false;
    port = Number(port);
  }
  return typeof port === 'number' && Number.isInteger(port) && port >= 1 && port <= 65535;
}

function isValidEndpoint(endpoint) {
  if (typeof endpoint !== 'string' || endpoint.length === 0 || endpoint.length > 300) return false;
  if (/\s/.test(endpoint)) return false;
  const idx = endpoint.lastIndexOf(':');
  if (idx <= 0 || idx === endpoint.length - 1) return false;
  const host = endpoint.slice(0, idx);
  const port = endpoint.slice(idx + 1);
  if (host.includes(':')) return false;
  return isValidHost(host) && isValidPort(port);
}

function parseEndpoint(endpoint) {
  const idx = endpoint.lastIndexOf(':');
  return { host: endpoint.slice(0, idx), port: Number(endpoint.slice(idx + 1)) };
}

async function pairAndConnect({ adb }, { pairingEndpoint, connectEndpoint = null, code } = {}) {
  if (!isValidPairCode(code)) return { ok: false, errorCode: 'E_PAIR_CODE' };
  if (!isValidEndpoint(pairingEndpoint)) return { ok: false, errorCode: 'E_BAD_REQUEST' };
  if (
    connectEndpoint !== null &&
    connectEndpoint !== undefined &&
    connectEndpoint !== '' &&
    !isValidEndpoint(connectEndpoint)
  ) {
    return { ok: false, errorCode: 'E_BAD_REQUEST' };
  }

  let pairResult;
  try {
    pairResult = await adb.pair(pairingEndpoint, code);
  } catch {
    return { ok: false, errorCode: 'E_PAIR_FAILED' };
  }
  if (!pairResult || !pairResult.ok) {
    const codeOut = pairResult && pairResult.code;
    if (codeOut === 'PAIR_CODE_INVALID') return { ok: false, errorCode: 'E_PAIR_CODE' };
    if (codeOut === 'PAIR_UNREACHABLE') return { ok: false, errorCode: 'E_CONNECT_FAILED' };
    return { ok: false, errorCode: 'E_PAIR_FAILED' };
  }

  let svc = null;
  if (connectEndpoint) {
    const { host, port } = parseEndpoint(connectEndpoint);
    svc = { name: '', host, port };
  }

  let devices = parseDevices(await adb.devices());
  let serial = findTargetSerial(devices, svc);
  if (serial) return { ok: true, serial };

  if (connectEndpoint) {
    try {
      await adb.connect(connectEndpoint);
    } catch {
      /* reconsulta abaixo */
    }
    devices = parseDevices(await adb.devices());
    serial = findTargetSerial(devices, svc);
    if (serial) return { ok: true, serial };
  }

  if (devices.some((d) => d.state === 'unauthorized')) {
    return { ok: false, errorCode: 'E_UNAUTHORIZED' };
  }
  return { ok: false, errorCode: 'E_CONNECT_FAILED' };
}

module.exports = {
  isValidPairCode,
  isValidHost,
  isValidPort,
  isValidEndpoint,
  pairAndConnect,
};

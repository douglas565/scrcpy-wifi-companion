'use strict';

/** Parser de `adb devices -l` (SPEC §3.3). */

const STATE_MAP = Object.freeze({
  device: 'device',
  offline: 'offline',
  unauthorized: 'unauthorized',
  authorizing: 'authorizing',
});

/**
 * @param {string} stdout
 * @returns {Array<{serial:string,state:string,model?:string,product?:string,device?:string,transportId?:string}>}
 */
function parseDevices(stdout) {
  const out = [];
  if (typeof stdout !== 'string' || stdout.length === 0) return out;
  for (const rawLine of stdout.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line) continue;
    if (/^list of devices attached$/i.test(line)) continue;
    if (line.startsWith('*')) continue;
    if (/^adb:/i.test(line)) continue;
    if (/^error:/i.test(line)) continue;

    const tokens = line.split(/\s+/).filter(Boolean);
    if (tokens.length < 2) continue;
    const serial = tokens[0];
    const rest = line.slice(line.indexOf(serial) + serial.length).trim();

    let state;
    let afterState;
    if (/^no\s+permissions\b/i.test(rest)) {
      state = 'no_permissions';
      afterState = rest.replace(/^no\s+permissions\s*/i, '');
    } else {
      const parts = rest.split(/\s+/);
      const rawState = (parts.shift() || '').toLowerCase();
      state = STATE_MAP[rawState] || 'other';
      afterState = parts.join(' ');
    }

    const entry = { serial, state };
    const fieldRe = /(\w+):(\S+)/g;
    let m;
    while ((m = fieldRe.exec(afterState)) !== null) {
      const [, key, value] = m;
      if (key === 'model') entry.model = value;
      else if (key === 'product') entry.product = value;
      else if (key === 'device') entry.device = value;
      else if (key === 'transport_id') entry.transportId = value;
    }
    out.push(entry);
  }
  return out;
}

function matchService(devices, svc) {
  if (!svc) return null;
  const hostPort = svc.host && svc.port ? `${svc.host}:${svc.port}` : null;
  for (const d of devices) {
    if (d.state !== 'device') continue;
    if (!svc.name && hostPort && d.serial === hostPort) return d.serial;
    if (svc.name) {
      if (
        d.serial === svc.name ||
        d.serial === `${svc.name}.` ||
        d.serial.startsWith(svc.name)
      ) {
        return d.serial;
      }
    }
    if (hostPort && d.serial === hostPort) return d.serial;
  }
  return null;
}

/**
 * (a) casa pelo nome mDNS / ip:porta; (b) único device; (c) null.
 */
function findTargetSerial(devices, svc) {
  const list = Array.isArray(devices) ? devices : [];
  const devs = list.filter((d) => d && d.state === 'device');
  if (devs.length === 0) return null;
  if (svc) {
    const bySvc = matchService(devs, svc);
    if (bySvc) return bySvc;
  }
  if (devs.length === 1) return devs[0].serial;
  return null;
}

/** true quando há mais de um device e nenhum casamento único pelo serviço. */
function hasAmbiguousDevices(devices, svc) {
  const list = Array.isArray(devices) ? devices : [];
  const devs = list.filter((d) => d && d.state === 'device');
  if (devs.length <= 1) return false;
  if (svc && matchService(devs, svc)) return false;
  return true;
}

module.exports = { parseDevices, findTargetSerial, hasAmbiguousDevices };

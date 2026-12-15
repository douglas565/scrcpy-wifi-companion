'use strict';

/**
 * Parser da saída de `adb mdns services` (SPEC §3.3 / §8).
 *
 * type MdnsService = { name: string; type: 'pairing'|'connect'|'legacy'|'other'; host: string; port: number; raw: string }
 */

const HEADER_RE = /^list of discovered mdns services$/i;
const TYPE_RE = /^_(adb|adb-tls-pairing|adb-tls-connect)\._tcp\.?$/;
const ENDPOINT_RE = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3}):(\d{1,5})$/;

function mapType(token) {
  if (!TYPE_RE.test(token)) return null;
  if (token.startsWith('_adb-tls-pairing')) return 'pairing';
  if (token.startsWith('_adb-tls-connect')) return 'connect';
  return 'legacy';
}

function parseEndpoint(token) {
  const m = ENDPOINT_RE.exec(token);
  if (!m) return null;
  const octets = [m[1], m[2], m[3], m[4]].map((v) => Number(v));
  const port = Number(m[5]);
  if (octets.some((o) => !Number.isInteger(o) || o < 0 || o > 255)) return null;
  if (!Number.isInteger(port) || port < 1 || port > 65535) return null;
  return { host: octets.join('.'), port };
}

/**
 * @param {string} stdout
 * @returns {Array<{name:string,type:string,host:string,port:number,raw:string}>}
 */
function parseMdnsServices(stdout) {
  const out = [];
  if (typeof stdout !== 'string' || stdout.length === 0) return out;
  const byType = new Map();
  for (const rawLine of stdout.split(/\r?\n/)) {
    const raw = rawLine;
    const line = rawLine.trim();
    if (!line) continue;
    if (HEADER_RE.test(line)) continue;
    const tokens = line.split(/\s+/).filter(Boolean);
    if (tokens.length < 3) continue;
    const name = tokens[0];
    let type = null;
    let endpoint = null;
    for (let i = 1; i < tokens.length; i += 1) {
      if (!type) {
        const t = mapType(tokens[i]);
        if (t) {
          type = t;
          continue;
        }
      }
      if (!endpoint) {
        const ep = parseEndpoint(tokens[i]);
        if (ep) endpoint = ep;
      }
    }
    // Endpoint deve ser o último token (regra 4); IPv6/formatos estranhos são ignorados.
    const ep = parseEndpoint(tokens[tokens.length - 1]);
    if (!type || !ep) continue;
    if (!name) continue;
    endpoint = ep;
    // Regra 6: duplicado do mesmo tipo mantém o último válido.
    byType.set(type, { name, type, host: endpoint.host, port: endpoint.port, raw });
  }
  for (const v of byType.values()) out.push(v);
  return out;
}

/**
 * Escolhe os serviços relevantes (um por tipo). Se lastHost for informado e houver
 * serviço com host === lastHost, prefere-o; senão, o último válido.
 * @param {Array<{name:string,type:string,host:string,port:number}>} services
 * @param {string|null} [lastHost]
 */
function pickServices(services, lastHost) {
  const list = Array.isArray(services) ? services.filter((s) => s && typeof s === 'object') : [];
  const pick = (type) => {
    const candidates = list.filter((s) => s.type === type);
    if (candidates.length === 0) return null;
    if (lastHost) {
      const preferred = [...candidates].reverse().find((s) => s.host === lastHost);
      if (preferred) return preferred;
    }
    return candidates[candidates.length - 1];
  };
  return {
    pairing: pick('pairing'),
    connect: pick('connect'),
    legacy: pick('legacy'),
  };
}

module.exports = { parseMdnsServices, pickServices };

'use strict';

/**
 * Sanitização de logs (SPEC §3.3 — pura, nesta ordem):
 * 1) remove ANSI; 2) tokens GitHub → ‹token›; 3) Bearer → Bearer ‹token›;
 * 4) em linhas com pair/código/pairing, \b\d{6}\b → ••••••;
 * 5) em linhas de `adb pair` sempre; 6) remove controles; 7) trunca em 2000 chars.
 */

const ANSI_RE = /\x1b\[[0-9;]*[A-Za-z]/g;
const GH_TOKEN_RE = /(gh[pousr]_[A-Za-z0-9_]{20,}|github_pat_[A-Za-z0-9_]{20,})/g;
const BEARER_RE = /bearer\s+[A-Za-z0-9._\-]+/gi;
const CODE6_RE = /\b\d{6}\b/g;
const CONTROL_RE = /[\x00-\x08\x0b\x0c\x0e-\x1f]/g;
const MAX_LEN = 2000;

/**
 * @param {string} input
 * @returns {string}
 */
function sanitize(input) {
  if (input === null || input === undefined) return '';
  let s = typeof input === 'string' ? input : String(input);
  // 1) ANSI
  s = s.replace(ANSI_RE, '');
  // 2) tokens GitHub
  s = s.replace(GH_TOKEN_RE, '‹token›');
  // 3) Bearer
  s = s.replace(BEARER_RE, 'Bearer ‹token›');
  // 4/5) códigos de pareamento de 6 dígitos
  const mentionsPair = /pair|c[oó]digo|pairing/i.test(s);
  const isAdbPair = /adb\s+pair\b/i.test(s) || /\bpair\s+\S+\s+\d{6}\b/i.test(s);
  if (mentionsPair || isAdbPair) {
    s = s.replace(CODE6_RE, '••••••');
  }
  // 6) caracteres de controle
  s = s.replace(CONTROL_RE, '');
  // 7) truncamento
  if (s.length > MAX_LEN) {
    const extra = s.length - MAX_LEN;
    s = `${s.slice(0, MAX_LEN)}…[+${extra}]`;
  }
  return s;
}

module.exports = { sanitize, MAX_LEN };

'use strict';

/** Backoff determinístico em segundos (SPEC §3.3 / ADR §6.3). */
const BACKOFF_SECONDS = Object.freeze([1, 2, 4, 8, 16, 30]);

/**
 * @param {number} attempt tentativa 1-based
 * @returns {number} segundos de espera
 */
function backoffDelaySeconds(attempt) {
  const n = Number(attempt);
  if (!Number.isFinite(n) || n < 1) return BACKOFF_SECONDS[0];
  const idx = Math.floor(n) - 1;
  if (idx >= BACKOFF_SECONDS.length) return BACKOFF_SECONDS[BACKOFF_SECONDS.length - 1];
  return BACKOFF_SECONDS[idx];
}

module.exports = { backoffDelaySeconds, BACKOFF_SECONDS };

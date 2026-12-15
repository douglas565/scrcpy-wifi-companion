'use strict';

const { STATES } = require('./constants');

/**
 * Máquina de estados da conexão (SPEC §3.3 / ADR §6.2).
 * Pura e determinística: não executa efeitos, apenas informa quais.
 */
function createStateMachine(opts = {}) {
  const maxAttempts = Number.isInteger(opts.maxAttempts) && opts.maxAttempts > 0 ? opts.maxAttempts : 12;
  const initial = STATES.includes(opts.initial) ? opts.initial : 'DESCONECTADO';

  let state = initial;
  let ctx = freshContext();

  function freshContext() {
    return {
      attempt: 0,
      phase: null,
      resumeMirror: false,
      pairFailures: 0,
      maxAttempts,
      lastErrorCode: null,
      fatal: false,
    };
  }

  function cloneCtx() {
    return { ...ctx };
  }

  function result(prevState, effects, changed) {
    return { state, effects, changed };
  }

  function setError(code, fatal) {
    ctx.lastErrorCode = code || 'E_UNKNOWN';
    ctx.fatal = Boolean(fatal);
  }

  function resetContext() {
    ctx = freshContext();
  }

  function serviceHasConnect(payload) {
    if (!payload || typeof payload !== 'object') return false;
    if (payload.connect === true || payload.hasConnect === true) return true;
    if (payload.pairingOnly === true) return false;
    if (payload.kind === 'connect' || payload.type === 'connect') return true;
    if (payload.service && payload.service.type === 'connect') return true;
    if (payload.connectService) return true;
    return false;
  }

  function pairFailReason(payload) {
    const reason = payload && (payload.reason || payload.errorCode || payload.code);
    return typeof reason === 'string' ? reason : '';
  }

  function send(event, payload = {}) {
    const prev = state;
    const p = payload && typeof payload === 'object' ? payload : {};

    // Eventos globais.
    if (event === 'FATAL') {
      const code = p.code || p.errorCode || ctx.lastErrorCode || 'E_UNKNOWN';
      const effects = ['EMIT_ERROR'];
      if (state === 'TRANSMITINDO') effects.push('STOP_SCRCPY');
      state = 'ERRO';
      setError(code, true);
      ctx.phase = null;
      ctx.resumeMirror = false;
      ctx.attempt = 0;
      return result(prev, effects, true);
    }

    if (event === 'USER_STOP') {
      if (state === 'DESCONECTADO') {
        resetContext();
        return result(prev, [], false);
      }
      state = 'DESCONECTADO';
      resetContext();
      return result(prev, ['CANCEL_RETRY', 'STOP_SCRCPY', 'STOP_DISCOVERY'], prev !== 'DESCONECTADO');
    }

    switch (state) {
      case 'DESCONECTADO': {
        if (event === 'SERVICE_FOUND') {
          if (serviceHasConnect(p)) {
            state = 'RECONEXIONANDO';
            ctx.attempt = 1;
            ctx.phase = 'first-connect';
            ctx.resumeMirror = false;
            ctx.lastErrorCode = null;
            ctx.fatal = false;
            return result(prev, ['CONNECT_NOW'], true);
          }
          state = 'DESCOBERTO';
          ctx.attempt = 0;
          ctx.phase = null;
          return result(prev, [], true);
        }
        if (event === 'USER_MANUAL_ENDPOINT') {
          state = 'RECONEXIONANDO';
          ctx.attempt = 1;
          ctx.phase = 'first-connect';
          ctx.resumeMirror = false;
          ctx.lastErrorCode = null;
          ctx.fatal = false;
          return result(prev, ['CONNECT_MANUAL'], true);
        }
        if (event === 'USER_PAIR') {
          state = 'PAREANDO';
          ctx.phase = 'pair';
          ctx.pairFailures = 0;
          ctx.lastErrorCode = null;
          ctx.fatal = false;
          return result(prev, ['OPEN_PAIR_FLOW'], true);
        }
        return result(prev, [], false);
      }

      case 'DESCOBERTO': {
        if (event === 'USER_PAIR') {
          state = 'PAREANDO';
          ctx.phase = 'pair';
          ctx.pairFailures = 0;
          ctx.lastErrorCode = null;
          ctx.fatal = false;
          return result(prev, ['OPEN_PAIR_FLOW'], true);
        }
        if (event === 'USER_CONNECT') {
          state = 'RECONEXIONANDO';
          ctx.attempt = 1;
          ctx.phase = 'first-connect';
          ctx.resumeMirror = false;
          ctx.lastErrorCode = null;
          ctx.fatal = false;
          return result(prev, ['CONNECT_NOW'], true);
        }
        if (event === 'SCAN_EMPTY') {
          if (typeof p.misses === 'number' && p.misses < 2) return result(prev, [], false);
          state = 'DESCONECTADO';
          ctx.attempt = 0;
          return result(prev, [], true);
        }
        if (event === 'USER_MANUAL_ENDPOINT') {
          state = 'RECONEXIONANDO';
          ctx.attempt = 1;
          ctx.phase = 'first-connect';
          ctx.resumeMirror = false;
          ctx.lastErrorCode = null;
          ctx.fatal = false;
          return result(prev, ['CONNECT_MANUAL'], true);
        }
        if (event === 'USER_DISCONNECT') {
          state = 'DESCONECTADO';
          return result(prev, ['ADB_DISCONNECT'], true);
        }
        return result(prev, [], false);
      }

      case 'PAREANDO': {
        if (event === 'PAIR_OK') {
          ctx.phase = 'connecting';
          ctx.lastErrorCode = null;
          return result(prev, ['CONNECT_AFTER_PAIR'], true);
        }
        if (event === 'PAIR_FAIL') {
          const reason = pairFailReason(p);
          if (/expired|expir|service_lost/i.test(reason)) {
            state = 'ERRO';
            setError('E_PAIR_EXPIRED', false);
            ctx.phase = null;
            return result(prev, ['EMIT_ERROR'], true);
          }
          if (/unreachable|timeout/i.test(reason)) {
            state = 'ERRO';
            setError('E_CONNECT_FAILED', false);
            ctx.phase = null;
            return result(prev, ['EMIT_ERROR'], true);
          }
          ctx.pairFailures += 1;
          if (ctx.pairFailures >= 3) {
            state = 'ERRO';
            setError('E_PAIR_FAILED', false);
            ctx.phase = null;
            return result(prev, ['EMIT_ERROR'], true);
          }
          ctx.lastErrorCode = 'E_PAIR_CODE';
          return result(prev, [], true);
        }
        if (event === 'PAIR_CANCEL' || event === 'USER_CANCEL') {
          state = 'DESCONECTADO';
          ctx.phase = null;
          ctx.pairFailures = 0;
          ctx.lastErrorCode = null;
          return result(prev, ['CANCEL_PAIR'], true);
        }
        if (event === 'CONNECT_OK') {
          state = 'CONECTADO';
          ctx.phase = null;
          ctx.pairFailures = 0;
          ctx.attempt = 0;
          ctx.resumeMirror = false;
          ctx.lastErrorCode = null;
          ctx.fatal = false;
          return result(prev, ['LOAD_DEVICE_INFO'], true);
        }
        if (event === 'TIMEOUT') {
          state = 'ERRO';
          setError('E_TIMEOUT', false);
          ctx.phase = null;
          return result(prev, ['EMIT_ERROR'], true);
        }
        if (event === 'USER_DISCONNECT') {
          state = 'DESCONECTADO';
          ctx.phase = null;
          ctx.pairFailures = 0;
          return result(prev, ['CANCEL_PAIR', 'ADB_DISCONNECT'], true);
        }
        return result(prev, [], false);
      }

      case 'CONECTADO': {
        if (event === 'AUTO_START_MIRROR' || event === 'USER_START_MIRROR') {
          state = 'TRANSMITINDO';
          ctx.phase = null;
          ctx.attempt = 0;
          ctx.resumeMirror = false;
          ctx.lastErrorCode = null;
          ctx.fatal = false;
          return result(prev, ['START_SCRCPY'], true);
        }
        if (event === 'LINK_LOST') {
          state = 'RECONEXIONANDO';
          ctx.attempt = 1;
          ctx.phase = p.phase || 'reconnect';
          ctx.resumeMirror = false;
          ctx.lastErrorCode = 'E_LINK_LOST';
          ctx.fatal = false;
          return result(prev, ['STOP_SCRCPY'], true);
        }
        if (event === 'USER_DISCONNECT') {
          state = 'DESCONECTADO';
          resetContext();
          return result(prev, ['ADB_DISCONNECT'], true);
        }
        if (event === 'USER_STOP_MIRROR') {
          return result(prev, ['STOP_SCRCPY'], true);
        }
        if (event === 'USER_CANCEL') {
          state = 'DESCONECTADO';
          resetContext();
          return result(prev, [], true);
        }
        return result(prev, [], false);
      }

      case 'TRANSMITINDO': {
        if (event === 'SCRCPY_EXIT' || event === 'LINK_LOST') {
          const errorCode = event === 'SCRCPY_EXIT' ? 'E_SCRCPY_EXIT' : 'E_LINK_LOST';
          const autoReconnect = p.autoReconnect !== false;
          if (!autoReconnect) {
            state = 'ERRO';
            setError(p.errorCode || errorCode, false);
            ctx.phase = null;
            ctx.resumeMirror = false;
            return result(prev, ['STOP_SCRCPY', 'EMIT_ERROR'], true);
          }
          state = 'RECONEXIONANDO';
          ctx.attempt = 1;
          ctx.phase = 'reconnect';
          ctx.resumeMirror = true;
          ctx.lastErrorCode = p.errorCode || errorCode;
          ctx.fatal = false;
          return result(prev, ['STOP_SCRCPY'], true);
        }
        if (event === 'USER_STOP_MIRROR') {
          state = 'CONECTADO';
          ctx.resumeMirror = false;
          ctx.attempt = 0;
          ctx.phase = null;
          ctx.lastErrorCode = null;
          return result(prev, ['STOP_SCRCPY'], true);
        }
        if (event === 'USER_DISCONNECT') {
          state = 'DESCONECTADO';
          resetContext();
          return result(prev, ['STOP_SCRCPY', 'ADB_DISCONNECT'], true);
        }
        return result(prev, [], false);
      }

      case 'RECONEXIONANDO': {
        if (event === 'CONNECT_OK') {
          ctx.attempt = 0;
          ctx.phase = null;
          ctx.lastErrorCode = null;
          ctx.fatal = false;
          if (ctx.resumeMirror) {
            state = 'TRANSMITINDO';
            ctx.resumeMirror = false;
            return result(prev, ['START_SCRCPY'], true);
          }
          state = 'CONECTADO';
          return result(prev, ['LOAD_DEVICE_INFO'], true);
        }
        if (event === 'RETRY_FAIL') {
          if (ctx.attempt < ctx.maxAttempts) {
            ctx.attempt += 1;
            ctx.lastErrorCode = p.errorCode || ctx.lastErrorCode || 'E_LINK_LOST';
            return result(prev, ['SCHEDULE_RETRY'], true);
          }
          state = 'ERRO';
          setError('E_LINK_LOST', false);
          ctx.phase = null;
          ctx.resumeMirror = false;
          return result(prev, ['EMIT_ERROR'], true);
        }
        if (event === 'USER_RETRY') {
          ctx.attempt = 1;
          ctx.phase = 'first-connect';
          ctx.lastErrorCode = null;
          return result(prev, ['CONNECT_NOW'], true);
        }
        if (event === 'USER_MANUAL_ENDPOINT') {
          ctx.attempt = 1;
          ctx.phase = 'first-connect';
          ctx.lastErrorCode = null;
          return result(prev, ['CONNECT_MANUAL'], true);
        }
        if (event === 'USER_DISCONNECT') {
          state = 'DESCONECTADO';
          resetContext();
          return result(prev, ['CANCEL_RETRY', 'ADB_DISCONNECT'], true);
        }
        return result(prev, [], false);
      }

      case 'ERRO': {
        if (event === 'USER_RETRY') {
          if (ctx.fatal) return result(prev, [], false);
          state = 'RECONEXIONANDO';
          ctx.attempt = 1;
          ctx.phase = 'first-connect';
          ctx.resumeMirror = false;
          ctx.lastErrorCode = null;
          ctx.fatal = false;
          return result(prev, ['CONNECT_NOW'], true);
        }
        if (event === 'USER_MANUAL_ENDPOINT') {
          state = 'RECONEXIONANDO';
          ctx.attempt = 1;
          ctx.phase = 'first-connect';
          ctx.resumeMirror = false;
          ctx.lastErrorCode = null;
          ctx.fatal = false;
          return result(prev, ['CONNECT_MANUAL'], true);
        }
        if (event === 'USER_PAIR') {
          if (ctx.fatal) return result(prev, [], false);
          state = 'PAREANDO';
          ctx.phase = 'pair';
          ctx.pairFailures = 0;
          ctx.lastErrorCode = null;
          ctx.fatal = false;
          return result(prev, ['OPEN_PAIR_FLOW'], true);
        }
        if (event === 'USER_CANCEL') {
          state = 'DESCONECTADO';
          resetContext();
          return result(prev, [], true);
        }
        if (event === 'USER_DISCONNECT') {
          state = 'DESCONECTADO';
          resetContext();
          return result(prev, ['ADB_DISCONNECT'], true);
        }
        return result(prev, [], false);
      }
    }
  }

  return {
    getState: () => state,
    getContext: () => cloneCtx(),
    send,
    snapshot: () => ({ state, context: cloneCtx() }),
    reset: () => {
      state = initial;
      resetContext();
    },
  };
}

module.exports = { createStateMachine };

'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { createStateMachine } = require('../src/core/stateMachine');

function make(opts) {
  return createStateMachine(opts);
}

test('stateMachine: caminho feliz DESCONECTADO→DESCOBERTO→PAREANDO→CONECTADO→TRANSMITINDO', () => {
  const sm = make();
  assert.equal(sm.getState(), 'DESCONECTADO');
  let r = sm.send('SERVICE_FOUND', { connect: false });
  assert.equal(r.state, 'DESCOBERTO');
  assert.equal(r.changed, true);

  r = sm.send('USER_PAIR');
  assert.equal(r.state, 'PAREANDO');
  assert.deepEqual(r.effects, ['OPEN_PAIR_FLOW']);
  assert.equal(sm.getContext().phase, 'pair');

  r = sm.send('PAIR_OK');
  assert.equal(r.state, 'PAREANDO');
  assert.deepEqual(r.effects, ['CONNECT_AFTER_PAIR']);
  assert.equal(sm.getContext().phase, 'connecting');

  r = sm.send('CONNECT_OK');
  assert.equal(r.state, 'CONECTADO');
  assert.deepEqual(r.effects, ['LOAD_DEVICE_INFO']);
  assert.equal(sm.getContext().pairFailures, 0);

  r = sm.send('USER_START_MIRROR');
  assert.equal(r.state, 'TRANSMITINDO');
  assert.deepEqual(r.effects, ['START_SCRCPY']);

  r = sm.send('AUTO_START_MIRROR');
  assert.equal(r.changed, false);
});

test('stateMachine: SERVICE_FOUND com connect vai para RECONEXIONANDO first-connect', () => {
  const sm = make();
  const r = sm.send('SERVICE_FOUND', { connect: true });
  assert.equal(r.state, 'RECONEXIONANDO');
  assert.deepEqual(r.effects, ['CONNECT_NOW']);
  assert.equal(sm.getContext().phase, 'first-connect');
  assert.equal(sm.getContext().attempt, 1);
  assert.equal(sm.send('SERVICE_FOUND', { service: { type: 'connect' } }).changed, false);
});

test('stateMachine: LINK_LOST de CONECTADO e TRANSMITINDO vai para RECONEXIONANDO', () => {
  const sm = make({ initial: 'CONECTADO' });
  let r = sm.send('LINK_LOST');
  assert.equal(r.state, 'RECONEXIONANDO');
  assert.equal(r.effects.includes('STOP_SCRCPY'), true);

  const sm2 = make({ initial: 'TRANSMITINDO' });
  r = sm2.send('LINK_LOST');
  assert.equal(r.state, 'RECONEXIONANDO');
  assert.equal(sm2.getContext().resumeMirror, true);

  r = sm2.send('CONNECT_OK');
  assert.equal(r.state, 'TRANSMITINDO');
  assert.deepEqual(r.effects, ['START_SCRCPY']);
});

test('stateMachine: CONNECT_OK sem resumeMirror → CONECTADO', () => {
  const sm = make({ initial: 'RECONEXIONANDO' });
  const r = sm.send('CONNECT_OK');
  assert.equal(r.state, 'CONECTADO');
  assert.deepEqual(r.effects, ['LOAD_DEVICE_INFO']);
  assert.equal(sm.getContext().attempt, 0);
});

test('stateMachine: 12 RETRY_FAIL → ERRO E_LINK_LOST não fatal', () => {
  const sm = make();
  sm.send('SERVICE_FOUND', { connect: true });
  assert.equal(sm.getContext().attempt, 1);
  for (let i = 1; i < 12; i += 1) {
    const r = sm.send('RETRY_FAIL');
    assert.equal(r.state, 'RECONEXIONANDO');
    assert.deepEqual(r.effects, ['SCHEDULE_RETRY']);
  }
  assert.equal(sm.getContext().attempt, 12);
  const r = sm.send('RETRY_FAIL');
  assert.equal(r.state, 'ERRO');
  assert.equal(sm.getContext().lastErrorCode, 'E_LINK_LOST');
  assert.equal(sm.getContext().fatal, false);
});

test('stateMachine: PAIR_FAIL code_invalid 3x → ERRO E_PAIR_FAILED; zera ao conectar', () => {
  const sm = make({ initial: 'PAREANDO' });
  let r = sm.send('PAIR_FAIL', { reason: 'code_invalid' });
  assert.equal(r.state, 'PAREANDO');
  assert.equal(sm.getContext().pairFailures, 1);
  r = sm.send('PAIR_FAIL', { reason: 'code_invalid' });
  assert.equal(sm.getContext().pairFailures, 2);
  r = sm.send('PAIR_FAIL', { reason: 'code_invalid' });
  assert.equal(r.state, 'ERRO');
  assert.equal(sm.getContext().lastErrorCode, 'E_PAIR_FAILED');
  assert.equal(sm.getContext().fatal, false);

  const sm2 = make({ initial: 'PAREANDO' });
  sm2.send('PAIR_FAIL', { reason: 'code_invalid' });
  sm2.send('PAIR_OK');
  sm2.send('CONNECT_OK');
  assert.equal(sm2.getContext().pairFailures, 0);
});

test('stateMachine: PAIR_FAIL expired → ERRO E_PAIR_EXPIRED e unreachable → E_CONNECT_FAILED', () => {
  let sm = make({ initial: 'PAREANDO' });
  let r = sm.send('PAIR_FAIL', { reason: 'expired' });
  assert.equal(r.state, 'ERRO');
  assert.equal(sm.getContext().lastErrorCode, 'E_PAIR_EXPIRED');

  sm = make({ initial: 'PAREANDO' });
  r = sm.send('PAIR_FAIL', { reason: 'unreachable' });
  assert.equal(r.state, 'ERRO');
  assert.equal(sm.getContext().lastErrorCode, 'E_CONNECT_FAILED');
});

test('stateMachine: TIMEOUT em PAREANDO → ERRO E_TIMEOUT; USER_CANCEL → DESCONECTADO', () => {
  const sm = make({ initial: 'PAREANDO' });
  const r = sm.send('TIMEOUT');
  assert.equal(r.state, 'ERRO');
  assert.equal(sm.getContext().lastErrorCode, 'E_TIMEOUT');
  const r2 = sm.send('USER_CANCEL');
  assert.equal(r2.state, 'DESCONECTADO');
  assert.equal(sm.getContext().lastErrorCode, null);
});

test('stateMachine: USER_RETRY em ERRO não fatal volta; fatal (E_ANDROID_OLD) não volta', () => {
  let sm = make({ initial: 'PAREANDO' });
  sm.send('TIMEOUT');
  assert.equal(sm.getState(), 'ERRO');
  assert.equal(sm.getContext().fatal, false);
  let r = sm.send('USER_RETRY');
  assert.equal(r.state, 'RECONEXIONANDO');
  assert.deepEqual(r.effects, ['CONNECT_NOW']);

  sm = make();
  sm.send('FATAL', { code: 'E_ANDROID_OLD' });
  assert.equal(sm.getContext().fatal, true);
  r = sm.send('USER_RETRY');
  assert.equal(r.state, 'ERRO');
  assert.equal(r.changed, false);
});

test('stateMachine: USER_STOP de todos os estados → DESCONECTADO', () => {
  const states = ['DESCONECTADO', 'DESCOBERTO', 'PAREANDO', 'CONECTADO', 'TRANSMITINDO', 'RECONEXIONANDO', 'ERRO'];
  for (const initial of states) {
    const sm = make({ initial });
    const r = sm.send('USER_STOP');
    assert.equal(r.state, 'DESCONECTADO', `falhou em ${initial}`);
    assert.equal(sm.getContext().attempt, 0);
    assert.equal(sm.getContext().resumeMirror, false);
  }
});

test('stateMachine: evento inválido é ignorado sem efeito', () => {
  const sm = make();
  const r = sm.send('RETRY_FAIL');
  assert.equal(r.changed, false);
  assert.deepEqual(r.effects, []);
  assert.equal(r.state, 'DESCONECTADO');
  const r2 = sm.send('PAIR_OK');
  assert.equal(r2.changed, false);
});

test('stateMachine: snapshot isolado, reset e getters', () => {
  const sm = make({ maxAttempts: 5, initial: 'CONECTADO' });
  const snap = sm.snapshot();
  snap.state = 'ERRO';
  snap.context.attempt = 99;
  assert.equal(sm.getState(), 'CONECTADO');
  assert.equal(sm.getContext().attempt, 0);
  assert.equal(sm.getContext().maxAttempts, 5);
  sm.reset();
  assert.equal(sm.getState(), 'CONECTADO');
});

test('stateMachine: SCAN_EMPTY respeita misses ≥2', () => {
  const sm = make({ initial: 'DESCOBERTO' });
  assert.equal(sm.send('SCAN_EMPTY', { misses: 1 }).changed, false);
  assert.equal(sm.send('SCAN_EMPTY', { misses: 2 }).state, 'DESCONECTADO');
});

test('stateMachine: USER_MANUAL_ENDPOINT de DESCONECTADO/DESCOBERTO/ERRO/RECONEXIONANDO', () => {
  for (const initial of ['DESCONECTADO', 'DESCOBERTO', 'ERRO', 'RECONEXIONANDO']) {
    const sm = make({ initial });
    const r = sm.send('USER_MANUAL_ENDPOINT');
    assert.equal(r.state, 'RECONEXIONANDO');
    assert.deepEqual(r.effects, ['CONNECT_MANUAL']);
  }
});

test('stateMachine: ramos extras (USER_CONNECT, USER_DISCONNECT, USER_PAIR, USER_STOP_MIRROR, PAIR_CANCEL)', () => {
  let sm = make({ initial: 'DESCOBERTO' });
  assert.equal(sm.send('USER_CONNECT').state, 'RECONEXIONANDO');
  assert.equal(sm.send('USER_DISCONNECT').state, 'DESCONECTADO');
  sm = make({ initial: 'DESCOBERTO' });
  assert.equal(sm.send('USER_DISCONNECT').state, 'DESCONECTADO');
  sm = make({ initial: 'DESCOBERTO' });
  assert.equal(sm.send('RETRY_FAIL').changed, false);

  sm = make({ initial: 'PAREANDO' });
  assert.equal(sm.send('USER_DISCONNECT').state, 'DESCONECTADO');

  sm = make({ initial: 'CONECTADO' });
  assert.equal(sm.send('USER_STOP_MIRROR').state, 'CONECTADO');
  assert.equal(sm.send('USER_CANCEL').state, 'DESCONECTADO');

  sm = make({ initial: 'TRANSMITINDO' });
  assert.equal(sm.send('USER_STOP_MIRROR').state, 'CONECTADO');
  assert.equal(sm.send('USER_DISCONNECT').state, 'DESCONECTADO');

  sm = make({ initial: 'PAREANDO' });
  const r = sm.send('PAIR_CANCEL');
  assert.equal(r.state, 'DESCONECTADO');
  assert.deepEqual(r.effects, ['CANCEL_PAIR']);

  sm = make({ initial: 'TRANSMITINDO' });
  assert.equal(sm.send('SCRCPY_EXIT', { autoReconnect: false }).state, 'ERRO');
  assert.equal(sm.getContext().lastErrorCode, 'E_SCRCPY_EXIT');

  sm = make({ initial: 'RECONEXIONANDO' });
  assert.equal(sm.send('USER_RETRY').state, 'RECONEXIONANDO');
  assert.equal(sm.send('USER_MANUAL_ENDPOINT').state, 'RECONEXIONANDO');
  assert.equal(sm.send('USER_DISCONNECT').state, 'DESCONECTADO');

  sm = make({ initial: 'ERRO' });
  assert.equal(sm.send('USER_PAIR').state, 'PAREANDO');
  assert.equal(sm.send('USER_CANCEL').state, 'DESCONECTADO');
  assert.equal(sm.send('USER_DISCONNECT').state, 'DESCONECTADO');
  assert.equal(sm.send('USER_MANUAL_ENDPOINT').state, 'RECONEXIONANDO');

  // Ramos finais (evento inválido em PAREANDO/CONECTADO e disconnect em TRANSMITINDO)
  sm = make({ initial: 'PAREANDO' });
  assert.equal(sm.send('USER_CONNECT').changed, false);
  sm = make({ initial: 'CONECTADO' });
  assert.equal(sm.send('SERVICE_FOUND').changed, false);
  sm = make({ initial: 'TRANSMITINDO' });
  const rEnd = sm.send('USER_DISCONNECT');
  assert.equal(rEnd.state, 'DESCONECTADO');
  assert.equal(rEnd.effects.includes('STOP_SCRCPY'), true);
});

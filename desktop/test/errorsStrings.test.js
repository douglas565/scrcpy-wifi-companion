'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { ERRORS, getError } = require('../src/core/errors');
const { STATES_UI, AUX, interpolate, stateText } = require('../src/core/strings');

const EXPECTED_CODES = [
  'E_ADB_MISSING', 'E_ADB_START', 'E_ADB_PORT', 'E_MDNS_DISABLED', 'E_PAIR_CODE',
  'E_PAIR_FAILED', 'E_PAIR_EXPIRED', 'E_CONNECT_FAILED', 'E_UNAUTHORIZED', 'E_ANDROID_OLD',
  'E_DEVICE_BUSY', 'E_SCRCPY_MISSING', 'E_SCRCPY_EXIT', 'E_LINK_LOST', 'E_TIMEOUT',
  'E_APK_MISSING', 'E_INSTALL_FAILED', 'E_GRANT_FAILED', 'E_BAD_REQUEST',
];

test('errors: todo código do catálogo tem title/detail não vazios e fatal/actions', () => {
  for (const code of EXPECTED_CODES) {
    const e = ERRORS[code];
    assert.ok(e, `faltando ${code}`);
    assert.equal(typeof e.title, 'string');
    assert.ok(e.title.length > 0, `title vazio ${code}`);
    assert.equal(typeof e.detail, 'string');
    assert.ok(e.detail.length > 0, `detail vazio ${code}`);
    assert.equal(typeof e.fatal, 'boolean');
    assert.ok(Array.isArray(e.actions));
  }
  assert.equal(getError('E_XX').code, 'E_BAD_REQUEST');
  assert.equal(getError('E_PAIR_EXPIRED').fatal, false);
});

test('strings: todos os estados têm title/body/status (exceto erro)', () => {
  const states = ['DESCONECTADO', 'DESCOBERTO', 'PAREANDO', 'CONECTADO', 'TRANSMITINDO', 'RECONEXIONANDO'];
  for (const s of states) {
    assert.ok(STATES_UI[s], `faltando estado ${s}`);
    assert.ok(STATES_UI[s].title && STATES_UI[s].status, `campos vazios em ${s}`);
    assert.equal(typeof STATES_UI[s].body, 'string');
  }
  assert.ok(STATES_UI.ERRO.title);
  assert.equal(STATES_UI.TRANSMITINDO.badge.playback, 'Áudio do celular');
  assert.equal(STATES_UI.TRANSMITINDO.badge.playbackDup, 'Som no celular + PC');
  assert.equal(STATES_UI.TRANSMITINDO.badge.none, 'Só vídeo');
});

test('strings: interpolação cobre placeholders usados', () => {
  assert.equal(interpolate('Oi {nome}, {n} anos', { nome: 'Ana', n: 3 }), 'Oi Ana, 3 anos');
  assert.equal(interpolate('Sem {chave}', {}), 'Sem {chave}');
  assert.equal(interpolate(null, {}), '');
  assert.equal(interpolate('x', null), 'x');
  assert.equal(
    stateText('RECONEXIONANDO', 'body', { seconds: 4, attempt: 2, max: 12 }),
    'A conexão caiu. Tentando de novo em 4s (tentativa 2 de 12).',
  );
  assert.equal(stateText('DESCONECTADO', 'title'), 'Vamos conectar seu celular');
  assert.equal(stateText('INEXISTENTE', 'title'), '');
  assert.equal(AUX.manual.title, 'Inserir IP e porta');
  assert.equal(AUX.warnings.audioFallback, 'Não foi possível capturar o áudio; seguindo só com vídeo.');
});

'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { sanitize } = require('../src/core/sanitize');

test('código de pareamento em linha de adb pair → ••••••', () => {
  const out = sanitize('adb pair 192.168.0.23:37215 123456');
  assert.equal(out, 'adb pair 192.168.0.23:37215 ••••••');
  assert.ok(!out.includes('123456'));
});

test('código de pareamento em linha com "Código"/"pairing" → ••••••', () => {
  assert.equal(sanitize('Código recebido: 654321'), 'Código recebido: ••••••');
  assert.equal(sanitize('pairing code 111222'), 'pairing code ••••••');
});

test('ghp_… e github_pat_… → ‹token›', () => {
  const ghp = `ghp_${'A1b2C3d4E5f6G7h8I9j0K1l2'}`;
  const pat = `github_pat_${'ab12CD34ef56GH78ij90KL12'}`;
  assert.equal(sanitize(`token=${ghp} ok`), 'token=‹token› ok');
  assert.equal(sanitize(`x ${pat} y`), 'x ‹token› y');
  assert.ok(!sanitize(ghp).includes('ghp_'));
  assert.ok(!sanitize(pat).includes('github_pat_'));
});

test('Bearer abc.def → Bearer ‹token›', () => {
  assert.equal(sanitize('Authorization: Bearer abc.def'), 'Authorization: Bearer ‹token›');
  assert.equal(sanitize('bearer xyz-123_A'), 'Bearer ‹token›');
});

test('ANSI removido', () => {
  assert.equal(sanitize('\x1b[31merror\x1b[0m: falhou'), 'error: falhou');
  assert.equal(sanitize('\x1b[1;32mOK\x1b[0m'), 'OK');
});

test('caracteres de controle removidos', () => {
  assert.equal(sanitize('a\x00b\x07c\x0bd\x0ce\x1ff'), 'abcdef');
  assert.equal(sanitize('linha\x08normal'), 'linhanormal');
});

test('linha de 5000 chars truncada em 2000 com sufixo', () => {
  const long = 'x'.repeat(5000);
  const out = sanitize(long);
  assert.equal(out.length, 2000 + '…[+3000]'.length);
  assert.ok(out.startsWith('x'.repeat(2000)));
  assert.ok(out.endsWith('…[+3000]'));
});

test('texto normal inalterado', () => {
  const line = 'INFO: Device: Pixel 8 (Android 15) conectado em 192.168.0.23:41023';
  assert.equal(sanitize(line), line);
  assert.equal(sanitize('List of devices attached'), 'List of devices attached');
});

test('entradas vazias/nulas não lançam', () => {
  assert.equal(sanitize(null), '');
  assert.equal(sanitize(undefined), '');
  assert.equal(sanitize(''), '');
});

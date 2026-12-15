'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createLogger } = require('../src/core/logger');

function tmpDir() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'logger-test-'));
}

test('logger: grava JSONL, recent() e child() marca módulo', () => {
  const dir = tmpDir();
  const logger = createLogger({ dir });
  const adb = logger.child('adb');
  adb.info('pair 192.168.0.23:37215 123456', { code: '123456' });
  adb.warn('aviso');
  adb.debug('dbg');
  adb.error('erro', 'string data');

  const recent = logger.recent(3);
  assert.equal(recent.length, 3);
  assert.equal(recent[0].level, 'warn');
  assert.equal(recent[2].module, 'app.adb');

  const raw = fs.readFileSync(path.join(dir, 'companion.log'), 'utf8');
  const lines = raw.trim().split('\n').map((l) => JSON.parse(l));
  assert.equal(lines.length, 4);
  assert.equal(lines[0].module, 'app.adb');
  assert.equal(lines[0].msg.includes('123456'), false);
  assert.equal(lines[0].msg.includes('••••••'), true);
  assert.equal(lines[0].data.includes('123456'), false);
  assert.equal(lines[3].data, 'string data');
  logger.close();
  logger.info('após close', undefined);
  assert.equal(fs.readFileSync(path.join(dir, 'companion.log'), 'utf8').trim().split('\n').length, 4);
});

test('logger: rotação em 1 MB mantém 3 arquivos', () => {
  const dir = tmpDir();
  const logger = createLogger({ dir, maxBytes: 200, maxFiles: 3 });
  for (let i = 0; i < 20; i += 1) logger.info(`linha ${i} ${'x'.repeat(40)}`);
  const files = fs.readdirSync(dir);
  assert.ok(files.includes('companion.log'));
  assert.ok(files.includes('companion.log.1'));
  assert.ok(files.includes('companion.log.2'));
  assert.equal(files.includes('companion.log.3'), false);
  logger.close();
});

test('logger: recent default e child aninhado', () => {
  const dir = tmpDir();
  const logger = createLogger({ dir, ringSize: 3 });
  logger.info('a');
  logger.info('b');
  logger.info('c');
  logger.info('d');
  assert.deepEqual(logger.recent().map((l) => l.msg), ['b', 'c', 'd']);
  const sub = logger.child('a').child('b');
  sub.info('nested');
  assert.equal(logger.recent(1)[0].module, 'app.a.b');
  logger.flush();
  logger.close();
});

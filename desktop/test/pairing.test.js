'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const {
  isValidPairCode,
  isValidHost,
  isValidPort,
  isValidEndpoint,
  pairAndConnect,
} = require('../src/core/pairing');

test('pairing: validações básicas', () => {
  assert.equal(isValidPairCode('123456'), true);
  assert.equal(isValidPairCode('12345'), false);
  assert.equal(isValidPairCode(123456), false);
  assert.equal(isValidPairCode('abcdef'), false);

  assert.equal(isValidHost('192.168.0.23'), true);
  assert.equal(isValidHost('192.168.0.256'), false);
  assert.equal(isValidHost('01.2.3.4'), false);
  assert.equal(isValidHost('meu-pc.local'), true);
  assert.equal(isValidHost('localhost'), true);
  assert.equal(isValidHost('host com espaço'), false);
  assert.equal(isValidHost('host/path'), false);
  assert.equal(isValidHost('http://x'), false);
  assert.equal(isValidHost(''), false);
  assert.equal(isValidHost(null), false);
  assert.equal(isValidHost('host..x'), false);
  assert.equal(isValidHost('123.456'), false);

  assert.equal(isValidPort(1), true);
  assert.equal(isValidPort(65535), true);
  assert.equal(isValidPort('41023'), true);
  assert.equal(isValidPort(0), false);
  assert.equal(isValidPort(65536), false);
  assert.equal(isValidPort('12a'), false);
  assert.equal(isValidPort(12.5), false);

  assert.equal(isValidEndpoint('192.168.0.23:41023'), true);
  assert.equal(isValidEndpoint('localhost:1'), true);
  assert.equal(isValidEndpoint('192.168.0.23'), false);
  assert.equal(isValidEndpoint(':41023'), false);
  assert.equal(isValidEndpoint('192.168.0.23:'), false);
  assert.equal(isValidEndpoint('a b:1234'), false);
  assert.equal(isValidEndpoint('::1:1234'), false);
  assert.equal(isValidEndpoint(''), false);
});

function fakeAdb(overrides = {}) {
  const calls = { pair: [], connect: [], devices: 0 };
  const adb = {
    async pair(endpoint, code) {
      calls.pair.push({ endpoint, code });
      return overrides.pair ? overrides.pair(endpoint, code) : { ok: true, guid: 'g' };
    },
    async connect(endpoint) {
      calls.connect.push(endpoint);
      return overrides.connect ? overrides.connect(endpoint) : { ok: true };
    },
    async devices() {
      calls.devices += 1;
      return overrides.devices ? overrides.devices(calls.devices) : 'List of devices attached\n';
    },
  };
  return { adb, calls };
}

test('pairing: pairAndConnect valida entrada', async () => {
  const { adb, calls } = fakeAdb();
  let r = await pairAndConnect({ adb }, { pairingEndpoint: '192.168.0.23:37215', code: '12' });
  assert.deepEqual(r, { ok: false, errorCode: 'E_PAIR_CODE' });
  r = await pairAndConnect({ adb }, { pairingEndpoint: 'bad', code: '123456' });
  assert.deepEqual(r, { ok: false, errorCode: 'E_BAD_REQUEST' });
  r = await pairAndConnect({ adb }, { pairingEndpoint: '192.168.0.23:37215', connectEndpoint: 'bad', code: '123456' });
  assert.deepEqual(r, { ok: false, errorCode: 'E_BAD_REQUEST' });
  assert.equal(calls.pair.length, 0);
});

test('pairing: pairAndConnect feliz com device já disponível', async () => {
  const { adb, calls } = fakeAdb({
    devices: () => 'List of devices attached\n192.168.0.23:41023 device model:Pixel_8\n',
  });
  const r = await pairAndConnect({ adb }, { pairingEndpoint: '192.168.0.23:37215', code: '123456' });
  assert.deepEqual(r, { ok: true, serial: '192.168.0.23:41023' });
  assert.equal(calls.pair[0].code, '123456');
});

test('pairing: pairAndConnect chama connect e reconsulta', async () => {
  const { adb, calls } = fakeAdb({
    devices: (n) => (n === 1 ? 'List of devices attached\n' : 'List of devices attached\n192.168.0.23:41023 device\n'),
  });
  const r = await pairAndConnect(
    { adb },
    { pairingEndpoint: '192.168.0.23:37215', connectEndpoint: '192.168.0.23:41023', code: '123456' },
  );
  assert.deepEqual(r, { ok: true, serial: '192.168.0.23:41023' });
  assert.deepEqual(calls.connect, ['192.168.0.23:41023']);
});

test('pairing: pairAndConnect erros de pair e de conexão', async () => {
  let fake = fakeAdb({ pair: async () => ({ ok: false, code: 'PAIR_CODE_INVALID' }) });
  let r = await pairAndConnect({ adb: fake.adb }, { pairingEndpoint: '192.168.0.23:37215', code: '123456' });
  assert.deepEqual(r, { ok: false, errorCode: 'E_PAIR_CODE' });

  fake = fakeAdb({ pair: async () => ({ ok: false, code: 'PAIR_UNREACHABLE' }) });
  r = await pairAndConnect({ adb: fake.adb }, { pairingEndpoint: '192.168.0.23:37215', code: '123456' });
  assert.deepEqual(r, { ok: false, errorCode: 'E_CONNECT_FAILED' });

  fake = fakeAdb({ pair: async () => ({ ok: false }) });
  r = await pairAndConnect({ adb: fake.adb }, { pairingEndpoint: '192.168.0.23:37215', code: '123456' });
  assert.deepEqual(r, { ok: false, errorCode: 'E_PAIR_FAILED' });

  fake = fakeAdb({ pair: async () => { throw new Error('x'); } });
  r = await pairAndConnect({ adb: fake.adb }, { pairingEndpoint: '192.168.0.23:37215', code: '123456' });
  assert.deepEqual(r, { ok: false, errorCode: 'E_PAIR_FAILED' });

  fake = fakeAdb({ devices: () => 'List of devices attached\n192.168.0.23:41023 unauthorized\n' });
  r = await pairAndConnect({ adb: fake.adb }, { pairingEndpoint: '192.168.0.23:37215', code: '123456' });
  assert.deepEqual(r, { ok: false, errorCode: 'E_UNAUTHORIZED' });

  fake = fakeAdb();
  r = await pairAndConnect({ adb: fake.adb }, { pairingEndpoint: '192.168.0.23:37215', code: '123456' });
  assert.deepEqual(r, { ok: false, errorCode: 'E_CONNECT_FAILED' });
});

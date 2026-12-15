'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { ensureConnected } = require('../src/core/connector');

function fakeAdb({ devicesList, sdk = '35', connectOk = true }) {
  let call = 0;
  return {
    calls: { connect: 0, shell: 0 },
    async devices() {
      const text = typeof devicesList === 'function' ? devicesList(call++) : devicesList;
      return text;
    },
    async connect() {
      this.calls.connect += 1;
      return { ok: connectOk, message: connectOk ? 'connected to x' : 'failed' };
    },
    async shell() {
      this.calls.shell += 1;
      return { code: 0, stdout: `${sdk}\n`, stderr: '' };
    },
  };
}

test('connector: device já conectado retorna serial e checa SDK', async () => {
  const adb = fakeAdb({ devicesList: 'List of devices attached\nabc device\n' });
  const r = await ensureConnected({ adb }, { connectService: null });
  assert.deepEqual(r, { ok: true, serial: 'abc' });
  assert.equal(adb.calls.shell, 1);
});

test('connector: SDK < 30 → E_ANDROID_OLD', async () => {
  const adb = fakeAdb({ devicesList: 'List of devices attached\nabc device\n', sdk: '29' });
  const r = await ensureConnected({ adb }, {});
  assert.deepEqual(r, { ok: false, errorCode: 'E_ANDROID_OLD' });
});

test('connector: connect via serviço e reconsulta', async () => {
  const adb = fakeAdb({
    devicesList: (n) => (n === 0 ? 'List of devices attached\n' : 'List of devices attached\n192.168.0.23:41023 device\n'),
  });
  const r = await ensureConnected(
    { adb },
    { connectService: { name: 'x', host: '192.168.0.23', port: 41023 }, lastHost: '192.168.0.23' },
  );
  assert.deepEqual(r, { ok: true, serial: '192.168.0.23:41023' });
  assert.equal(adb.calls.connect, 1);
});

test('connector: unauthorized → E_UNAUTHORIZED; ambíguo → E_DEVICE_BUSY; vazio → E_CONNECT_FAILED', async () => {
  let adb = fakeAdb({ devicesList: 'List of devices attached\nabc unauthorized\n' });
  let r = await ensureConnected({ adb }, {});
  assert.deepEqual(r, { ok: false, errorCode: 'E_UNAUTHORIZED' });

  adb = fakeAdb({ devicesList: 'List of devices attached\nabc device\ndef device\n' });
  r = await ensureConnected({ adb }, {});
  assert.deepEqual(r, { ok: false, errorCode: 'E_DEVICE_BUSY' });

  adb = fakeAdb({ devicesList: 'List of devices attached\n' });
  r = await ensureConnected({ adb }, {});
  assert.deepEqual(r, { ok: false, errorCode: 'E_CONNECT_FAILED' });
});

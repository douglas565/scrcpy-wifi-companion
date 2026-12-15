'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const { AdbClient } = require('../src/core/adb');

function makeSpawn(handler) {
  const calls = [];
  function spawnImpl(bin, args, opts) {
    calls.push({ bin, args, opts });
    const child = new EventEmitter();
    child.stdout = new EventEmitter();
    child.stderr = new EventEmitter();
    child.stdin = { write() {}, end() {} };
    child.pid = 999;
    child.kill = () => {
      setImmediate(() => child.emit('close', null, 'SIGKILL'));
    };
    const res = handler(args);
    if (res && res.hang) {
      return child;
    }
    setImmediate(() => {
      if (res && res.stdout) child.stdout.emit('data', res.stdout);
      if (res && res.stderr) child.stderr.emit('data', res.stderr);
      child.emit('close', res && typeof res.code === 'number' ? res.code : 0);
    });
    return child;
  }
  return { spawnImpl, calls };
}

test('adb: run coleta stdout/stderr/code e respeita opções spawn', async () => {
  const { spawnImpl, calls } = makeSpawn(() => ({ code: 0, stdout: 'ok', stderr: 'err' }));
  const adb = new AdbClient({ adbPath: 'adb.exe', env: { X: '1' }, spawnImpl });
  const res = await adb.run(['devices']);
  assert.deepEqual(res, { code: 0, stdout: 'ok', stderr: 'err', timedOut: false });
  assert.equal(calls[0].bin, 'adb.exe');
  assert.deepEqual(calls[0].args, ['devices']);
  assert.equal(calls[0].opts.shell, false);
  assert.equal(calls[0].opts.windowsHide, true);
});

test('adb: run timeout mata o processo e retorna timedOut', async () => {
  const { spawnImpl } = makeSpawn(() => ({ hang: true }));
  const adb = new AdbClient({ adbPath: 'adb.exe', env: {}, spawnImpl });
  const res = await adb.run(['mdns', 'services'], { timeoutMs: 20 });
  assert.equal(res.timedOut, true);
  assert.equal(res.code, -1);
});

test('adb: run com spawn que lança retorna code -1', async () => {
  const adb = new AdbClient({ adbPath: 'adb.exe', env: {}, spawnImpl: () => { throw new Error('ENOENT'); } });
  const res = await adb.run(['x']);
  assert.equal(res.code, -1);
  assert.match(res.stderr, /ENOENT/);
});

test('adb: version, serverStatus, mdnsCheck, mdnsServices, devices', async () => {
  const outputs = [
    { code: 0, stdout: 'Android Debug Bridge version 1.0.41\nVersion 37.0.4-123456\n' },
    { code: 0, stdout: 'mdns_enabled: true\nmdns_backend: LIBADBMDNS\nversion: "37.0.4"\n' },
    { code: 0, stdout: 'mdns daemon version [adb discovery 0.0.0]\n' },
    { code: 0, stdout: 'List of discovered mdns services\n' },
    { code: 0, stdout: 'List of devices attached\nabc device\n' },
  ];
  const { spawnImpl } = makeSpawn((args) => outputs.shift() || { code: 0, stdout: '' });
  const adb = new AdbClient({ adbPath: 'adb.exe', env: {}, spawnImpl });
  const v = await adb.version();
  assert.equal(v.version, '37.0.4-123456');
  assert.equal(v.build, '1.0.41');
  const status = await adb.serverStatus();
  assert.deepEqual(status, { version: '37.0.4', mdnsEnabled: true, mdnsBackend: 'LIBADBMDNS' });
  const check = await adb.mdnsCheck();
  assert.equal(check.ok, true);
  assert.equal(check.daemon, 'adb discovery 0.0.0');
  assert.match(await adb.mdnsServices(), /List of discovered/);
  assert.match(await adb.devices(), /List of devices/);
});

test('adb: startServer falha com E_ADB_START', async () => {
  const { spawnImpl } = makeSpawn(() => ({ code: 1, stderr: 'boom' }));
  const adb = new AdbClient({ adbPath: 'adb.exe', env: {}, spawnImpl });
  await assert.rejects(() => adb.startServer(), (err) => err.code === 'E_ADB_START');
});

test('adb: pair classifica sucesso, código inválido e inalcançável', async () => {
  const results = [
    { code: 0, stdout: 'Successfully paired to 192.168.0.23:37215 [guid=adb-xyz]\n' },
    { code: 1, stdout: 'Failed: Wrong password or connection was dropped.\n' },
    { code: 1, stderr: 'error: protocol fault (couldn\'t read status): Connection refused' },
    { code: 1, stdout: 'No such device' },
    { code: 1, stdout: 'Failed: something else' },
  ];
  const { spawnImpl, calls } = makeSpawn(() => results.shift() || { code: 1, stdout: '' });
  const adb = new AdbClient({ adbPath: 'adb.exe', env: {}, spawnImpl });
  let r = await adb.pair('192.168.0.23:37215', '123456');
  assert.equal(r.ok, true);
  assert.equal(r.guid, 'adb-xyz');
  assert.deepEqual(calls[0].args, ['pair', '192.168.0.23:37215', '123456']);
  r = await adb.pair('x:1', '000000');
  assert.equal(r.ok, false);
  assert.equal(r.code, 'PAIR_CODE_INVALID');
  r = await adb.pair('x:1', '000000');
  assert.equal(r.code, 'PAIR_CODE_INVALID');
  r = await adb.pair('x:1', '000000');
  assert.equal(r.code, 'PAIR_UNREACHABLE');
  r = await adb.pair('x:1', '000000');
  assert.equal(r.code, 'PAIR_FAILED');
});

test('adb: connect, disconnect, getState, shell, install', async () => {
  const responses = [
    { code: 0, stdout: 'connected to 192.168.0.23:41023\n' },
    { code: 0, stdout: 'disconnected 192.168.0.23:41023\n' },
    { code: 0, stdout: 'disconnected\n' },
    { code: 0, stdout: 'device\n' },
    { code: 0, stdout: 'offline\n' },
    { code: 0, stdout: 'unauthorized\n' },
    { code: 0, stdout: '35\n' },
    { code: 0, stdout: 'Performing Streamed Install\nSuccess\n' },
    { code: 1, stdout: 'Failure [INSTALL_FAILED]' },
  ];
  const { spawnImpl, calls } = makeSpawn((args) => responses.shift() || { code: 0, stdout: '' });
  const adb = new AdbClient({ adbPath: 'adb.exe', env: {}, spawnImpl });
  assert.equal((await adb.connect('192.168.0.23:41023')).ok, true);
  await adb.disconnect('192.168.0.23:41023');
  assert.equal(calls[1].args[0], 'disconnect');
  await adb.disconnect();
  assert.deepEqual(calls[2].args, ['disconnect']);
  assert.equal(await adb.getState('abc'), 'device');
  assert.equal(await adb.getState('abc'), 'offline');
  assert.equal(await adb.getState('abc'), 'unauthorized');
  const shell = await adb.shell('abc', ['getprop', 'ro.build.version.sdk']);
  assert.equal(shell.stdout.trim(), '35');
  assert.deepEqual(calls[calls.length - 1].args, ['-s', 'abc', 'shell', 'getprop', 'ro.build.version.sdk']);
  assert.equal((await adb.install('abc', '/tmp/comp.apk')).ok, true);
  assert.equal((await adb.install('abc', '/tmp/comp.apk')).ok, false);
});

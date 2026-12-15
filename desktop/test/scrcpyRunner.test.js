'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const {
  ScrcpyRunner,
  selectAudioArgs,
  buildScrcpyArgs,
  classifyScrcpyFailure,
} = require('../src/core/scrcpyRunner');

test('scrcpyRunner: selectAudioArgs regras por SDK e preferência', () => {
  assert.deepEqual(selectAudioArgs({ sdk: 33, preference: 'auto', keepAudioOnPhone: false, codec: 'auto' }), ['--audio-source=playback']);
  assert.deepEqual(selectAudioArgs({ sdk: 33, preference: 'auto', keepAudioOnPhone: true, codec: 'auto' }), ['--audio-source=playback', '--audio-dup']);
  assert.deepEqual(selectAudioArgs({ sdk: 31, preference: 'auto', keepAudioOnPhone: true, codec: 'auto' }), ['--audio-source=output']);
  assert.deepEqual(selectAudioArgs({ sdk: 31, preference: 'playback', keepAudioOnPhone: true, codec: 'auto' }), ['--audio-source=output']);
  assert.deepEqual(selectAudioArgs({ sdk: 29, preference: 'auto', keepAudioOnPhone: false, codec: 'auto' }), ['--no-audio']);
  assert.deepEqual(selectAudioArgs({ sdk: 33, preference: 'none', keepAudioOnPhone: false, codec: 'auto' }), ['--no-audio']);
  assert.deepEqual(selectAudioArgs({ sdk: 33, preference: 'playback', keepAudioOnPhone: false, codec: 'auto', forceNoAudio: true }), ['--no-audio']);
  assert.deepEqual(selectAudioArgs({ sdk: 33, preference: 'auto', keepAudioOnPhone: false, codec: 'aac' }), ['--audio-source=playback', '--audio-codec=aac']);
  assert.deepEqual(selectAudioArgs({ sdk: 33, preference: 'auto', keepAudioOnPhone: false, codec: 'opus' }), ['--audio-source=playback', '--audio-codec=opus']);
  assert.deepEqual(selectAudioArgs({ sdk: 31, preference: 'output', keepAudioOnPhone: false, codec: 'auto' }), ['--audio-source=output']);
});

test('scrcpyRunner: buildScrcpyArgs ordem estável e maxSize condicional', () => {
  const base = {
    serial: 'abc',
    sdk: 33,
    audio: { preference: 'auto', keepAudioOnPhone: false, codec: 'auto' },
    video: { maxSize: 1024, bitRate: '8M' },
    windowTitle: 'Celular',
  };
  assert.deepEqual(buildScrcpyArgs(base), [
    '-s', 'abc',
    '--audio-source=playback',
    '--window-title', 'Celular',
    '--video-bit-rate', '8M',
    '--max-size', '1024',
  ]);
  assert.deepEqual(
    buildScrcpyArgs({ ...base, video: { maxSize: 0, bitRate: '4M' } }),
    ['-s', 'abc', '--audio-source=playback', '--window-title', 'Celular', '--video-bit-rate', '4M'],
  );
  assert.deepEqual(
    buildScrcpyArgs({ serial: 'x', sdk: 29, video: { maxSize: 0, bitRate: '8M' }, windowTitle: 'T' }),
    ['-s', 'x', '--no-audio', '--window-title', 'T', '--video-bit-rate', '8M'],
  );
});

test('scrcpyRunner: classifyScrcpyFailure', () => {
  assert.equal(classifyScrcpyFailure(['ERROR: Failed to initialize audio/opus']), 'audio_opus');
  assert.equal(classifyScrcpyFailure('Failed to initialize audio/opus codec'), 'audio_opus');
  assert.equal(classifyScrcpyFailure(['Failed to capture audio', 'x']), 'audio_capture');
  assert.equal(classifyScrcpyFailure(['Could not capture audio']), 'audio_capture');
  assert.equal(classifyScrcpyFailure(['Audio capture failed']), 'audio_capture');
  assert.equal(classifyScrcpyFailure(['INFO: Device: Pixel']), 'none');
  assert.equal(classifyScrcpyFailure(''), 'none');
});

function fakeSpawn() {
  const child = new EventEmitter();
  child.stdout = new EventEmitter();
  child.stderr = new EventEmitter();
  child.stdin = { write() {}, end() {} };
  child.pid = 4242;
  child.killed = false;
  child.kill = (sig) => {
    child.killed = sig;
    setImmediate(() => child.emit('close', 0, sig));
  };
  return child;
}

test('scrcpyRunner: start emite line, started via INFO: Device e exit', async () => {
  const child = fakeSpawn();
  const calls = [];
  const spawnImpl = (bin, args, opts) => {
    calls.push({ bin, args, opts });
    return child;
  };
  const runner = new ScrcpyRunner({ scrcpyPath: '/fake/scrcpy.exe', env: { A: '1' }, spawnImpl, startWindowMs: 50 });
  const lines = [];
  runner.on('line', (l) => lines.push(l));
  let started = 0;
  runner.on('started', () => (started += 1));
  const exited = new Promise((resolve) => runner.once('exit', resolve));

  await runner.start({
    serial: 'abc',
    sdk: 33,
    audio: { preference: 'auto', keepAudioOnPhone: false, codec: 'auto' },
    video: { maxSize: 1024, bitRate: '8M' },
    windowTitle: 'Celular',
  });
  assert.equal(runner.running, true);
  assert.equal(runner.pid, 4242);
  assert.equal(calls[0].opts.shell, false);
  assert.equal(calls[0].opts.windowsHide, true);

  child.stdout.emit('data', '\x1b[32mINFO: Device: Pixel 8\x1b[0m\nsegunda linha\n');
  assert.equal(started, 1);
  assert.equal(lines.length, 2);
  assert.equal(lines[0], 'INFO: Device: Pixel 8');

  child.emit('close', 0, null);
  const ex = await exited;
  assert.equal(ex.code, 0);
  assert.equal(runner.running, false);
  assert.equal(runner.pid, null);
  assert.ok(ex.uptimeMs >= 0);
});

test('scrcpyRunner: started por timeout de janela e stop mata processo', async () => {
  const child = fakeSpawn();
  const runner = new ScrcpyRunner({ scrcpyPath: '/fake', spawnImpl: () => child, startWindowMs: 10, killTimeoutMs: 50 });
  const started = new Promise((resolve) => runner.once('started', resolve));
  await runner.start({ serial: 'abc', sdk: 31, video: {}, windowTitle: 'X' });
  await started;
  const stopped = runner.stop();
  await stopped;
  assert.equal(child.killed, 'SIGTERM');
});

test('scrcpyRunner: start com spawn lançando rejeita e stop sem processo resolve', async () => {
  const runner = new ScrcpyRunner({ scrcpyPath: '/fake', spawnImpl: () => { throw new Error('boom'); } });
  await assert.rejects(() => runner.start({ serial: 'a', sdk: 33 }), /boom/);
  await runner.stop();
  assert.equal(runner.running, false);
});

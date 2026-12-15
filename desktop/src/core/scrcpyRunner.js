'use strict';

const { EventEmitter } = require('node:events');
const { spawn: defaultSpawn } = require('node:child_process');
const { sanitize } = require('./sanitize');

/** Seleção de áudio, args do scrcpy, classificação de falhas e runner (SPEC §3.3 / ADR §8). */

function selectAudioArgs({ sdk, preference = 'auto', keepAudioOnPhone = false, codec = 'auto', forceNoAudio = false } = {}) {
  const sdkNum = Number(sdk);
  if (forceNoAudio || preference === 'none' || !Number.isFinite(sdkNum) || sdkNum < 30) {
    return ['--no-audio'];
  }
  let source;
  if (preference === 'auto') source = sdkNum >= 33 ? 'playback' : 'output';
  else if (preference === 'playback') source = sdkNum >= 33 ? 'playback' : 'output';
  else source = preference === 'output' ? 'output' : 'output';

  const args = [`--audio-source=${source}`];
  if (source === 'playback' && keepAudioOnPhone) args.push('--audio-dup');
  if (codec === 'opus') args.push('--audio-codec=opus');
  else if (codec === 'aac') args.push('--audio-codec=aac');
  return args;
}

function buildScrcpyArgs({ serial, sdk, audio = {}, video = {}, windowTitle = 'Celular' } = {}) {
  const audioArgs = selectAudioArgs({
    sdk,
    preference: audio.preference || 'auto',
    keepAudioOnPhone: Boolean(audio.keepAudioOnPhone),
    codec: audio.codec || 'auto',
  });
  const args = ['-s', String(serial), ...audioArgs, '--window-title', String(windowTitle), '--video-bit-rate', String(video.bitRate || '8M')];
  const maxSize = Number(video.maxSize);
  if (Number.isFinite(maxSize) && maxSize > 0) args.push('--max-size', String(maxSize));
  return args;
}

function classifyScrcpyFailure(lines) {
  const text = Array.isArray(lines) ? lines.join('\n') : String(lines || '');
  if (/Failed to initialize audio\/opus|Failed to initialize audio.*opus/i.test(text)) return 'audio_opus';
  if (/Failed to (initialize|capture) audio|Could not capture audio|Audio capture failed/i.test(text)) {
    return 'audio_capture';
  }
  return 'none';
}

const ANSI_RE = /\x1b\[[0-9;]*[A-Za-z]/g;

class ScrcpyRunner extends EventEmitter {
  constructor({ scrcpyPath, env = process.env, logger = null, spawnImpl = defaultSpawn, startWindowMs = 4000, killTimeoutMs = 3000 } = {}) {
    super();
    if (!scrcpyPath) throw new Error('ScrcpyRunner: scrcpyPath é obrigatório');
    this.scrcpyPath = scrcpyPath;
    this.env = env;
    this.logger = logger;
    this._spawn = spawnImpl;
    this.startWindowMs = startWindowMs;
    this.killTimeoutMs = killTimeoutMs;
    this._child = null;
    this._started = false;
    this._startedAt = 0;
    this._exited = true;
    this._buffers = { stdout: '', stderr: '' };
  }

  get running() {
    return Boolean(this._child) && !this._exited;
  }

  get pid() {
    return this._child && this._child.pid ? this._child.pid : null;
  }

  _handleLine(line) {
    const clean = sanitize(String(line).replace(ANSI_RE, '')).trimEnd();
    if (!clean) return;
    this.emit('line', clean);
    if (!this._started && /^INFO:\s*Device:/i.test(clean)) {
      this._markStarted();
    }
  }

  _markStarted() {
    if (this._started) return;
    this._started = true;
    this.emit('started');
  }

  start(opts = {}) {
    if (this.running) return Promise.reject(new Error('ScrcpyRunner: já está em execução'));
    const args = buildScrcpyArgs(opts);
    this._started = false;
    this._exited = false;
    this._startedAt = Date.now();
    this._buffers = { stdout: '', stderr: '' };
    let child;
    try {
      child = this._spawn(this.scrcpyPath, args, { env: this.env, windowsHide: true, shell: false });
    } catch (err) {
      this._exited = true;
      return Promise.reject(err);
    }
    this._child = child;
    this._startTimer = setTimeout(() => {
      if (this.running) this._markStarted();
    }, this.startWindowMs);

    const attach = (stream, name) => {
      if (!stream) return;
      stream.on('data', (chunk) => {
        this._buffers[name] += chunk.toString();
        const parts = this._buffers[name].split(/\r?\n/);
        this._buffers[name] = parts.pop();
        for (const part of parts) this._handleLine(part);
      });
    };
    attach(child.stdout, 'stdout');
    attach(child.stderr, 'stderr');

    child.on('error', (err) => {
      if (this.logger) this.logger.error('scrcpy spawn falhou', err && err.message);
    });
    child.on('close', (code, signal) => {
      if (this._startTimer) clearTimeout(this._startTimer);
      for (const name of ['stdout', 'stderr']) {
        if (this._buffers[name]) {
          this._handleLine(this._buffers[name]);
          this._buffers[name] = '';
        }
      }
      const wasExited = this._exited;
      this._exited = true;
      this._child = null;
      if (!wasExited) {
        this.emit('exit', { code, signal, uptimeMs: Date.now() - this._startedAt });
      }
    });
    return Promise.resolve();
  }

  stop() {
    const child = this._child;
    if (!child || this._exited) return Promise.resolve();
    return new Promise((resolve) => {
      let done = false;
      const finish = () => {
        if (done) return;
        done = true;
        resolve();
      };
      const onClose = () => finish();
      child.once('close', onClose);
      try {
        child.kill('SIGTERM');
      } catch {
        /* ignore */
      }
      const timer = setTimeout(() => {
        if (done) return;
        try {
          if (process.platform === 'win32' && child.pid) {
            defaultSpawn('taskkill', ['/PID', String(child.pid), '/T', '/F'], { windowsHide: true });
          } else {
            child.kill('SIGKILL');
          }
        } catch {
          /* ignore */
        }
        setTimeout(finish, 200);
      }, this.killTimeoutMs);
      timer.unref?.();
    });
  }
}

module.exports = { ScrcpyRunner, selectAudioArgs, buildScrcpyArgs, classifyScrcpyFailure };

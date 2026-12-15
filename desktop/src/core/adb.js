'use strict';

const { spawn: defaultSpawn } = require('node:child_process');

/** Cliente ADB via CLI (SPEC §3.3). Todas as chamadas usam spawn sem shell. */
class AdbClient {
  constructor({ adbPath, env = process.env, defaultTimeoutMs = 15000, spawnImpl = defaultSpawn } = {}) {
    if (!adbPath) throw new Error('AdbClient: adbPath é obrigatório');
    this.adbPath = adbPath;
    this.env = env;
    this.defaultTimeoutMs = defaultTimeoutMs;
    this._spawn = spawnImpl;
  }

  run(args, opts = {}) {
    const timeoutMs = Number.isFinite(opts.timeoutMs) ? opts.timeoutMs : this.defaultTimeoutMs;
    return new Promise((resolve) => {
      let child;
      try {
        child = this._spawn(this.adbPath, Array.isArray(args) ? args : [], {
          env: this.env,
          windowsHide: true,
          shell: false,
        });
      } catch (err) {
        resolve({ code: -1, stdout: '', stderr: String(err && err.message ? err.message : err), timedOut: false });
        return;
      }
      let stdout = '';
      let stderr = '';
      let timedOut = false;
      let settled = false;
      const timer = setTimeout(() => {
        timedOut = true;
        try {
          if (process.platform === 'win32' && child.pid) {
            defaultSpawn('taskkill', ['/PID', String(child.pid), '/T', '/F'], { windowsHide: true });
          }
          // semantics: SIGKILL direto no filho também no Windows — garante o 'close'
          // mesmo quando o taskkill não encontra o PID (ex.: child de teste/fake).
          if (child.kill) child.kill('SIGKILL');
        } catch {
          /* ignore */
        }
      }, timeoutMs);

      const finish = (code) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        resolve({ code: typeof code === 'number' ? code : -1, stdout, stderr, timedOut });
      };

      if (child.stdout) child.stdout.on('data', (d) => (stdout += d.toString()));
      if (child.stderr) child.stderr.on('data', (d) => (stderr += d.toString()));
      child.on('error', (err) => {
        stderr += String(err && err.message ? err.message : err);
        finish(-1);
      });
      child.on('close', (code) => finish(code));
      if (opts.input !== undefined && child.stdin) {
        try {
          child.stdin.write(String(opts.input));
          child.stdin.end();
        } catch {
          /* ignore */
        }
      }
    });
  }

  async version() {
    const res = await this.run(['--version'], { timeoutMs: 4000 });
    const raw = `${res.stdout}${res.stderr}`.trim();
    const buildMatch = /Android Debug Bridge version\s+([\w.\-]+)/i.exec(raw);
    const versionMatch = /^\s*Version\s+([\w.\-]+)/im.exec(raw);
    const build = buildMatch ? buildMatch[1] : '';
    const version = versionMatch ? versionMatch[1] : build;
    return { version, build, raw };
  }

  async startServer() {
    const res = await this.run(['start-server'], { timeoutMs: 10000 });
    if (res.code !== 0) {
      const err = new Error(res.stderr.trim() || 'adb start-server falhou');
      err.code = 'E_ADB_START';
      throw err;
    }
  }

  async serverStatus() {
    const res = await this.run(['server-status'], { timeoutMs: 4000 });
    const raw = `${res.stdout}\n${res.stderr}`;
    const mdnsMatch = /mdns_enabled:\s*(true|false)/i.exec(raw);
    const backendMatch = /mdns_backend:\s*(\S+)/i.exec(raw);
    const versionMatch = /version:\s*"?([\w.\-]+)"?/i.exec(raw);
    return {
      version: versionMatch ? versionMatch[1] : '',
      mdnsEnabled: mdnsMatch ? /true/i.test(mdnsMatch[1]) : false,
      mdnsBackend: backendMatch ? backendMatch[1] : '',
    };
  }

  async mdnsCheck() {
    const res = await this.run(['mdns', 'check'], { timeoutMs: 4000 });
    const raw = `${res.stdout}${res.stderr}`.trim();
    const ok = res.code === 0 && /mdns/i.test(raw) && !/not supported|error/i.test(raw);
    const m = /mdns daemon version\s*\[([^\]]*)\]/i.exec(raw);
    return { ok, daemon: m ? m[1] : raw.split(/\r?\n/)[0] || '' };
  }

  async mdnsServices() {
    const res = await this.run(['mdns', 'services'], { timeoutMs: 4000 });
    return res.stdout;
  }

  async pair(endpoint, code) {
    const res = await this.run(['pair', endpoint, String(code)], { timeoutMs: 30000 });
    const raw = `${res.stdout}\n${res.stderr}`;
    const message = raw.trim();
    if (/Failed:\s*Wrong password|wrong pairing code|protocol fault|error:\s*protocol fault/i.test(raw)) {
      return { ok: false, code: 'PAIR_CODE_INVALID', message };
    }
    if (/No such device|failed to resolve|Connection refused|timed out|No route/i.test(raw)) {
      return { ok: false, code: 'PAIR_UNREACHABLE', message };
    }
    if (res.code === 0 || /Successfully paired/i.test(raw)) {
      const g = /\[guid=([^\]]+)\]/i.exec(raw);
      return { ok: true, guid: g ? g[1] : undefined, message };
    }
    if (res.timedOut) return { ok: false, code: 'PAIR_UNREACHABLE', message };
    return { ok: false, code: 'PAIR_FAILED', message };
  }

  async connect(endpoint) {
    const res = await this.run(['connect', endpoint], { timeoutMs: 15000 });
    const raw = `${res.stdout}\n${res.stderr}`;
    const ok = /(already )?connected to/i.test(raw);
    return { ok, message: raw.trim() };
  }

  async disconnect(endpoint) {
    if (endpoint) await this.run(['disconnect', String(endpoint)], { timeoutMs: 4000 });
    else await this.run(['disconnect'], { timeoutMs: 4000 });
  }

  async devices() {
    const res = await this.run(['devices', '-l'], { timeoutMs: 4000 });
    return res.stdout;
  }

  async getState(serial) {
    const res = await this.run(['-s', String(serial), 'get-state'], { timeoutMs: 4000 });
    const raw = `${res.stdout} ${res.stderr}`.toLowerCase();
    if (res.code === 0 && /\bdevice\b/.test(raw.trim())) return 'device';
    if (/\boffline\b/.test(raw)) return 'offline';
    if (/\bunauthorized\b/.test(raw)) return 'unauthorized';
    if (/\bdevice\b/.test(raw)) return 'device';
    return 'unknown';
  }

  async shell(serial, args, opts = {}) {
    return this.run(['-s', String(serial), 'shell', ...(args || [])], {
      timeoutMs: opts.timeoutMs || 6000,
    });
  }

  async install(serial, apkPath) {
    const res = await this.run(['-s', String(serial), 'install', '-r', '-d', String(apkPath)], {
      timeoutMs: 120000,
    });
    const raw = `${res.stdout}\n${res.stderr}`.trim();
    return { ok: res.code === 0 && /Success/i.test(raw), message: raw };
  }
}

module.exports = { AdbClient };

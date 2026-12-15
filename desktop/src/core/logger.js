'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { sanitize } = require('./sanitize');

const DEFAULTS = Object.freeze({
  maxBytes: 1024 * 1024,
  maxFiles: 3,
  ringSize: 200,
  fileName: 'companion.log',
});

function rotateIfNeeded(filePath, maxBytes, maxFiles) {
  let stats;
  try {
    stats = fs.statSync(filePath);
  } catch {
    return;
  }
  if (stats.size < maxBytes) return;
  for (let i = maxFiles - 1; i >= 1; i -= 1) {
    const from = i === 1 ? filePath : `${filePath}.${i - 1}`;
    const to = `${filePath}.${i}`;
    if (fs.existsSync(from)) {
      try {
        fs.rmSync(to, { force: true });
      } catch {
        /* ignore */
      }
      try {
        fs.renameSync(from, to);
      } catch {
        /* ignore */
      }
    }
  }
}

function createLogger(opts = {}) {
  const dir = opts.dir;
  if (!dir) throw new Error('logger: dir é obrigatório');
  fs.mkdirSync(dir, { recursive: true });
  const maxBytes = opts.maxBytes || DEFAULTS.maxBytes;
  const maxFiles = opts.maxFiles || DEFAULTS.maxFiles;
  const ringSize = opts.ringSize || DEFAULTS.ringSize;
  const fileName = opts.fileName || DEFAULTS.fileName;
  const baseFile = path.join(dir, fileName);
  const ring = [];
  let closed = false;

  function write(level, moduleName, msg, data) {
    const rawMsg = String(msg === undefined || msg === null ? '' : msg);
    let serializedData = '';
    if (data !== undefined) {
      try {
        serializedData = typeof data === 'string' ? data : JSON.stringify(data);
      } catch {
        serializedData = String(data);
      }
    }
    const combined = serializedData ? `${rawMsg} ${serializedData}` : rawMsg;
    void combined;

    const cleanMsg = sanitize(rawMsg);
    let cleanData;
    if (serializedData) {
      cleanData = sanitize(serializedData);
      // Se a mensagem ou o próprio data indicam pareamento/código, mascara 6 dígitos no data também.
      if (/pair|c[oó]digo|pairing|"code"\s*:|"pin"\s*:/i.test(`${rawMsg} ${serializedData}`)) {
        cleanData = cleanData.replace(/\b\d{6}\b/g, '••••••');
      }
    }

    const entry = {
      ts: new Date().toISOString(),
      level,
      module: String(moduleName || 'app'),
      msg: cleanMsg,
    };
    if (cleanData !== undefined) {
      entry.data = cleanData;
    }
    ring.push(entry);
    while (ring.length > ringSize) ring.shift();
    if (closed) return entry;
    try {
      rotateIfNeeded(baseFile, maxBytes, maxFiles);
      fs.appendFileSync(baseFile, `${JSON.stringify(entry)}\n`, 'utf8');
    } catch {
      /* nunca deixa o log derrubar o app */
    }
    return entry;
  }

  function make(moduleName) {
    return {
      module: moduleName,
      info: (msg, data) => write('info', moduleName, msg, data),
      warn: (msg, data) => write('warn', moduleName, msg, data),
      error: (msg, data) => write('error', moduleName, msg, data),
      debug: (msg, data) => write('debug', moduleName, msg, data),
      child: (sub) => make(`${moduleName}.${sub}`),
      recent: (n) => {
        const count = Number.isFinite(n) && n > 0 ? Math.floor(n) : ringSize;
        return ring.slice(-count).map((e) => ({ ...e }));
      },
      flush: () => undefined,
      close: () => {
        closed = true;
      },
    };
  }

  return make('app');
}

module.exports = { createLogger, DEFAULTS };

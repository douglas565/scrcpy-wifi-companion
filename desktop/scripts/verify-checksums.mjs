#!/usr/bin/env node
// Revalida os arquivos extraídos em desktop/vendor/scrcpy-win64-v5.1/ contra o toolchain.lock.json.
import { createHash } from 'node:crypto';
import { createReadStream, existsSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const DESKTOP_DIR = resolve(__dirname, '..');
const ROOT_DIR = resolve(DESKTOP_DIR, '..');
const LOCK_PATH = join(ROOT_DIR, 'toolchain.lock.json');
const VENDOR_DIR = join(DESKTOP_DIR, 'vendor', 'scrcpy-win64-v5.1');
const ZIP_PATH = join(DESKTOP_DIR, 'vendor', '.cache', 'scrcpy-win64-v5.1.zip');

const errors = [];
const lock = JSON.parse(readFileSync(LOCK_PATH, 'utf8'));
const scrcpy = lock.scrcpy || {};

function sha256File(file) {
  return new Promise((res, rej) => {
    const h = createHash('sha256');
    createReadStream(file).on('data', (c) => h.update(c)).on('end', () => res(h.digest('hex'))).on('error', rej);
  });
}

function checkExists(rel, required = true) {
  const p = join(VENDOR_DIR, rel);
  const ok = existsSync(p);
  if (!ok && required) errors.push(`ausente: vendor/scrcpy-win64-v5.1/${rel}`);
  return ok;
}

for (const f of ['scrcpy.exe', 'adb.exe', 'scrcpy-server']) checkExists(f);

const serverPath = join(VENDOR_DIR, 'scrcpy-server');
if (existsSync(serverPath)) {
  const hash = await sha256File(serverPath);
  if (hash !== scrcpy.bundledServerSha256) {
    errors.push(`scrcpy-server SHA-256 divergente: ${hash} != ${scrcpy.bundledServerSha256}`);
  } else {
    console.log(`[verify-checksums] scrcpy-server OK (${hash})`);
  }
}

if (existsSync(ZIP_PATH)) {
  const size = statSync(ZIP_PATH).size;
  const hash = await sha256File(ZIP_PATH);
  if (size !== scrcpy.sizeBytes || hash !== scrcpy.sha256) {
    errors.push(`zip em cache divergente (size=${size}, sha256=${hash})`);
  } else {
    console.log(`[verify-checksums] zip em cache OK (${size} bytes, ${hash})`);
  }
} else {
  console.log('[verify-checksums] zip em cache ausente (ok — validação do zip é feita no fetch)');
}

if (errors.length) {
  for (const e of errors) console.error(`[verify-checksums] ERRO: ${e}`);
  process.exit(1);
}
console.log(`[verify-checksums] OK — arquivos em ${VENDOR_DIR}`);

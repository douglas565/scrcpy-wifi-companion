#!/usr/bin/env node
// Baixa o scrcpy-win64-v5.1.zip do toolchain.lock.json, confere tamanho e SHA-256
// e extrai para desktop/vendor/scrcpy-win64-v5.1/. Falha (exit != 0) se divergir.
import { createHash } from 'node:crypto';
import { createReadStream, existsSync, mkdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const DESKTOP_DIR = resolve(__dirname, '..');
const ROOT_DIR = resolve(DESKTOP_DIR, '..');
const LOCK_PATH = join(ROOT_DIR, 'toolchain.lock.json');
const VENDOR_DIR = join(DESKTOP_DIR, 'vendor');
const DEST_DIR = join(VENDOR_DIR, 'scrcpy-win64-v5.1');
const CACHE_DIR = join(VENDOR_DIR, '.cache');

function fail(msg) {
  console.error(`[fetch:scrcpy] ERRO: ${msg}`);
  process.exit(1);
}

function sha256File(file) {
  return new Promise((res, rej) => {
    const h = createHash('sha256');
    createReadStream(file)
      .on('data', (c) => h.update(c))
      .on('end', () => res(h.digest('hex')))
      .on('error', rej);
  });
}

const lock = JSON.parse(readFileSync(LOCK_PATH, 'utf8'));
const scrcpy = lock.scrcpy;
if (!scrcpy || !scrcpy.url || !scrcpy.sha256 || !scrcpy.sizeBytes) {
  fail('toolchain.lock.json sem scrcpy.url/sha256/sizeBytes');
}

mkdirSync(CACHE_DIR, { recursive: true });
const zipPath = join(CACHE_DIR, scrcpy.asset || 'scrcpy-win64-v5.1.zip');

async function verifyZip(file) {
  if (!existsSync(file)) return { ok: false, reason: 'arquivo ausente' };
  const size = statSync(file).size;
  if (size !== scrcpy.sizeBytes) {
    return { ok: false, reason: `tamanho divergente: ${size} != ${scrcpy.sizeBytes}` };
  }
  const hash = await sha256File(file);
  if (hash !== scrcpy.sha256) {
    return { ok: false, reason: `SHA-256 divergente: ${hash} != ${scrcpy.sha256}` };
  }
  return { ok: true, hash };
}

const override = process.env.SCRCPY_ZIP_FILE;
let cached;
if (override) {
  // Permite validar um zip local (ex.: critério AC14 com hash alterado) sem baixar de novo.
  if (!existsSync(override)) fail(`SCRCPY_ZIP_FILE não encontrado: ${override}`);
  rmSync(zipPath, { force: true });
  writeFileSync(zipPath, readFileSync(override));
  console.log(`[fetch:scrcpy] usando zip local ${override}`);
  cached = await verifyZip(zipPath);
} else if (existsSync(zipPath)) {
  cached = await verifyZip(zipPath);
} else {
  cached = { ok: false };
}

if (cached.ok) {
  console.log(`[fetch:scrcpy] zip em cache válido: ${zipPath} (${cached.hash})`);
} else {
  if (!override) {
    rmSync(zipPath, { force: true });
    console.log(`[fetch:scrcpy] baixando ${scrcpy.url}`);
    const res = await fetch(scrcpy.url, { redirect: 'follow' });
    if (!res.ok) fail(`download falhou: HTTP ${res.status} ${res.statusText}`);
    const buf = Buffer.from(await res.arrayBuffer());
    writeFileSync(zipPath, buf);
    console.log(`[fetch:scrcpy] baixado ${buf.length} bytes`);
    cached = await verifyZip(zipPath);
  }
  if (!cached.ok) {
    rmSync(zipPath, { force: true });
    fail(`zip inválido — ${cached.reason}`);
  }
  console.log(`[fetch:scrcpy] tamanho e SHA-256 conferem com o lock (${cached.hash})`);
}

// Extrai para um diretório temporário e localiza a pasta que contém scrcpy.exe.
const extractTmp = join(VENDOR_DIR, '.extract-tmp');
rmSync(extractTmp, { recursive: true, force: true });
mkdirSync(extractTmp, { recursive: true });

let extract;
if (process.platform === 'win32') {
  // tar.exe (bsdtar, nativo do Windows 10+) extrai zip sem depender do Expand-Archive,
  // que no PowerShell 7 falha com "Cannot find an overload for ExtractToDirectory".
  extract = spawnSync('tar', ['-xf', zipPath, '-C', extractTmp], { stdio: 'inherit' });
  if (extract.status !== 0 || extract.error) {
    extract = spawnSync('powershell.exe', ['-NoProfile', '-Command',
      `Expand-Archive -LiteralPath '${zipPath}' -DestinationPath '${extractTmp}' -Force`], { stdio: 'inherit' });
  }
} else {
  extract = spawnSync('unzip', ['-q', '-o', zipPath, '-d', extractTmp], { stdio: 'inherit' });
}
if (extract.status !== 0) fail(`falha ao extrair o zip (rc=${extract.status})`);

const { readdirSync } = await import('node:fs');
let sourceDir = null;
if (existsSync(join(extractTmp, 'scrcpy.exe'))) {
  sourceDir = extractTmp;
} else {
  const entries = readdirSync(extractTmp, { withFileTypes: true }).filter((e) => e.isDirectory());
  for (const e of entries) {
    const candidate = join(extractTmp, e.name);
    if (existsSync(join(candidate, 'scrcpy.exe'))) {
      sourceDir = candidate;
      break;
    }
  }
}
if (!sourceDir) fail('zip extraído não contém scrcpy.exe');
if (!existsSync(join(sourceDir, 'scrcpy-server'))) fail('zip extraído não contém scrcpy-server');

rmSync(DEST_DIR, { recursive: true, force: true });
mkdirSync(dirname(DEST_DIR), { recursive: true });
renameSync(sourceDir, DEST_DIR);
rmSync(extractTmp, { recursive: true, force: true });

// Confere o scrcpy-server contra o hash do lock antes de dar sucesso.
const serverHash = await sha256File(join(DEST_DIR, 'scrcpy-server'));
if (scrcpy.bundledServerSha256 && serverHash !== scrcpy.bundledServerSha256) {
  fail(`scrcpy-server SHA-256 divergente: ${serverHash} != ${scrcpy.bundledServerSha256}`);
}
console.log(`[fetch:scrcpy] extraído em ${DEST_DIR}`);
console.log(`[fetch:scrcpy] scrcpy-server sha256=${serverHash}`);
console.log('[fetch:scrcpy] OK');

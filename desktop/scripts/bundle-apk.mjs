#!/usr/bin/env node
// Copia o APK debug gerado pelo Gradle para desktop/resources/companion.apk.
import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const DESKTOP_DIR = resolve(__dirname, '..');
const ROOT_DIR = resolve(DESKTOP_DIR, '..');
const APK_SRC = join(ROOT_DIR, 'android', 'app', 'build', 'outputs', 'apk', 'debug', 'app-debug.apk');
const RES_DIR = join(DESKTOP_DIR, 'resources');
const APK_DEST = join(RES_DIR, 'companion.apk');

if (!existsSync(APK_SRC)) {
  console.error(`[bundle:apk] ERRO: APK não encontrado em ${APK_SRC}. Rode ./gradlew :app:assembleDebug antes.`);
  process.exit(1);
}
mkdirSync(RES_DIR, { recursive: true });
copyFileSync(APK_SRC, APK_DEST);
const buf = readFileSync(APK_DEST);
const sha = createHash('sha256').update(buf).digest('hex');
console.log(`[bundle:apk] ${APK_DEST} (${statSync(APK_DEST).size} bytes, sha256=${sha})`);

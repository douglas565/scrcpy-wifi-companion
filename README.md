# Scrcpy Wi-Fi Companion

Aplicativo Windows + app companheiro Android para espelhar o celular no PC via Wi‑Fi com o [scrcpy](https://github.com/Genymobile/scrcpy), sem cabo e sem digitar IP/porta.

> Status: **F2 — APK completo** (descoberta NsdManager, CompanionService com política/consentimento/notificação, UI pt‑BR completa, 25 testes JUnit verdes, `runs/` com provas) e spike registrado em `docs/spike/resultados.md` (bloqueio explícito: sem aparelho/KVM no LXC 100; veredito go condicional). O desktop (F3) está na `docs/SPEC-tecnica.md` §10.

## Estrutura

```
docs/       ADR-0001, SPEC técnica, spike ADB Wi‑Fi, design system e wireframes (docs/ui)
android/    App companheiro "Scrcpy Wi-Fi" (Kotlin + Views/Material 3, minSdk 30, target 36)
desktop/    App Electron "Scrcpy Wi-Fi Companion" (Windows x64, sem framework de UI)
toolchain.lock.json   versões fixadas (fonte única)
.github/workflows/build.yml   CI: ubuntu → APK, windows → .exe (só artefatos, sem publish)
runs/       evidências locais de build (não versionado)
```

## Toolchain (fixada em `toolchain.lock.json`)

| Componente | Versão |
|---|---|
| Node.js | 22.24.0 (engines `>=22.12.0`) |
| Electron / electron-builder | 45.7.0 / 26.18.0 |
| JDK | 17 (Temurin 17.0.21.1) |
| Gradle (wrapper) | 8.14.9 |
| AGP / Kotlin | 8.13.2 / 2.2.21 |
| Android compileSdk / targetSdk / minSdk | 36 / 36 / 30 |
| Build tools | 36.0.0 |
| scrcpy (Windows x64) | 5.1 (`scrcpy-win64-v5.1.zip`, SHA‑256 verificado contra o lock) |

## Android SDK (LXC 100 / Linux)

O SDK fica em um diretório dedicado, **fora** de `/usr/local`:

```bash
export ANDROID_HOME="$HOME/Android/Sdk"
export JAVA_HOME="$(dirname "$(dirname "$(readlink -f "$(which java)")")")"   # JDK 17
export PATH="$ANDROID_HOME/cmdline-tools/latest/bin:$ANDROID_HOME/platform-tools:$PATH"

sdkmanager --licenses
sdkmanager "platform-tools" "platforms;android-36" "build-tools;36.0.0"
```

## Build Android

```bash
cd android
./gradlew :app:testDebugUnitTest :app:assembleDebug --no-daemon
# saída: android/app/build/outputs/apk/debug/app-debug.apk
```

## Desktop

```bash
cd desktop
npm ci
npm run fetch:scrcpy       # baixa scrcpy-win64-v5.1.zip, valida tamanho + SHA-256, extrai em vendor/
npm run verify:checksums   # revalida os arquivos extraídos (inclui scrcpy-server)
npm test                   # node --test test/
npm run bundle:apk         # copia o APK debug para resources/companion.apk
npm run dist:win           # electron-builder NSIS x64 → dist/ScrcpyWifiCompanion-Setup-0.1.0.exe
```

Smoke local sem empacotar: `npm start` (precisa de display) ou `npm run dist:dir`.
Em Linux, `npm run dist:win` usa wine (instalado no LXC 100); o caminho canônico de release é o job `desktop` do CI em `windows-latest`.

`npm run fetch:scrcpy` falha com código ≠ 0 se o tamanho ou o SHA‑256 do zip divergirem do `toolchain.lock.json`. Para testar um zip local (ex.: validar o critério AC14), use `SCRCPY_ZIP_FILE=/caminho/scrcpy-win64-v5.1.zip npm run fetch:scrcpy`.

## Testes

```bash
cd desktop && npm test
```

Cobrem, nesta fase, o parser de `adb mdns services`, o backoff e a sanitização de logs (fixtures da SPEC §8).

## Documentação

- `docs/adr/ADR-0001-arquitetura.md` — decisões de arquitetura
- `docs/SPEC-tecnica.md` — contrato de implementação
- `docs/SPIKE-adb-wifi.md` — roteiro de verificação de `adb_wifi_enabled`
- `docs/ui/` — design system e wireframes (desktop e Android)

## Licença

MIT © 2026 Douglas — ver `LICENSE`.

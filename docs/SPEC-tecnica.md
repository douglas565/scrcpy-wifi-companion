# SPEC técnica — scrcpy-wifi-companion (v0.1.0)

> Contrato de implementação da F0. O **coder** implementa a partir daqui (F1 → F4). Este documento não contém código de produção: contém estrutura, interfaces, contratos, textos, tokens e critérios de aceite. A ADR correspondente é `ADR-0001-arquitetura.md`; o roteiro de verificação de `adb_wifi_enabled` é `SPIKE-adb-wifi.md`; os wireframes estão em `docs/ui/`.

---

## 1. Escopo e definições

- **Desktop** = aplicativo Windows "Scrcpy Wi-Fi Companion" (Electron 45, sem framework de UI).
- **APK / Companheiro** = app Android "Scrcpy Wi-Fi" (`com.douglas565.scrcpywifi`).
- **Alvo** = o celular do Groot (qualquer Android 11+).
- **Endpoint** = `host:porta` (IPv4 ou hostname + porta 1–65535).
- **Serial ADB** = identificador em `adb devices` (pode ser `ip:porta` ou `adb-<serial>-<sufixo>._adb-tls-connect._tcp`).
- **pt-BR obrigatório** em toda a UI dos dois apps (textos abaixo são o contrato; não improvisar tom).
- **Sem código de produção nesta fase**; nada é publicado (F5).

Constantes globais (usar em `core/constants.js` ou equivalente):

| Constante | Valor |
|---|---|
| `STATES` | `DESCONECTADO, DESCOBERTO, PAREANDO, CONECTADO, TRANSMITINDO, RECONEXIONANDO, ERRO` |
| `BACKOFF_SECONDS` | `[1, 2, 4, 8, 16, 30]` (teto 30) |
| `MAX_ATTEMPTS` | `12` (configurável) |
| `MDNS_POLL_MS` | `3000` |
| `LINK_POLL_CONNECTED_MS` | `2000` |
| `LINK_POLL_TRANSMITTING_MS` | `3000` |
| `MDNS_SCAN_TIMEOUT_MS` | `4000` |
| `PAIR_TIMEOUT_MS` | `30000` |
| `CONNECT_TIMEOUT_MS` | `15000` |
| `DEVICES_TIMEOUT_MS` | `4000` |
| `SHELL_TIMEOUT_MS` | `6000` |
| `INSTALL_TIMEOUT_MS` | `120000` |
| `SCRCPY_START_WINDOW_MS` | `8000` |
| `AUTO_START_DELAY_MS` | `300` |
| `MDNS_MISS_THRESHOLD` | `2` varreduras consecutivas |
| `PRIMARY_APK_NAME` | `companion.apk` |
| `ANDROID_PACKAGE` | `com.douglas565.scrcpywifi` |
| `DEFAULT_ADB_PORT` | `5038` (fallbacks 5039, 5040) |

---

## 2. Estrutura do repositório

```
scrcpy-wifi-companion/
├── README.md
├── LICENSE                                  (MIT, © 2026 Douglas)
├── .gitignore                               (node_modules, dist, vendor/, *.apk build, build/, .gradle/)
├── .editorconfig
├── toolchain.lock.json                      (copiar o entregue na F0)
├── docs/
│   ├── adr/ADR-0001-arquitetura.md
│   ├── SPEC-tecnica.md
│   ├── SPIKE-adb-wifi.md
│   ├── spike/resultados.md                  (criado na F2)
│   └── ui/{README.md,00-design-system.md,desktop-wireframes.md,android-wireframes.md}
├── .github/workflows/build.yml
├── android/
│   ├── settings.gradle.kts
│   ├── build.gradle.kts
│   ├── gradle.properties
│   ├── gradle/libs.versions.toml
│   ├── gradlew, gradlew.bat, gradle/wrapper/gradle-wrapper.{jar,properties}
│   └── app/
│       ├── build.gradle.kts, proguard-rules.pro
│       └── src/
│           ├── main/AndroidManifest.xml
│           ├── main/java/com/douglas565/scrcpywifi/
│           │   ├── MainActivity.kt
│           │   ├── core/AdbWifiController.kt
│           │   ├── core/CompanionPolicy.kt
│           │   ├── net/WirelessDebugInfo.kt
│           │   ├── service/CompanionService.kt
│           │   ├── receiver/BootReceiver.kt
│           │   └── prefs/CompanionPrefs.kt
│           ├── main/res/{layout,values,drawable,mipmap-anydpi-v26,xml}/
│           └── test/java/com/douglas565/scrcpywifi/{CompanionPolicyTest.kt,AdbWifiControllerTest.kt}
└── desktop/
    ├── package.json, package-lock.json, electron-builder.yml
    ├── scripts/{fetch-scrcpy.mjs,bundle-apk.mjs,verify-checksums.mjs}
    ├── src/main/{main.js,window.js,ipc.js,env.js}
    ├── src/preload/preload.js
    ├── src/core/{constants.js,adb.js,mdnsParser.js,devicesParser.js,stateMachine.js,backoff.js,
    │             pairing.js,connector.js,scrcpyRunner.js,orchestrator.js,configStore.js,
    │             logger.js,sanitize.js,errors.js,strings.js}
    ├── src/renderer/
    │   ├── index.html
    │   ├── styles/{tokens.css,base.css,components.css,layout.css,states.css}
    │   ├── js/{app.js,views.js,dom.js,format.js}
    │   └── assets/{icon.svg, estado-desconectado.svg, estado-pareando.svg, estado-transmitindo.svg, estado-erro.svg}
    ├── resources/{icon.ico, companion.apk (gerado por bundle-apk.mjs)}
    ├── vendor/scrcpy-win64-v5.1/             (gerado; gitignored)
    └── test/{mdnsParser,devicesParser,backoff,stateMachine,sanitize,logger,configStore,scrcpyRunner,errors}.test.js
```

Regra: **nenhum arquivo de `vendor/` ou build vai para o git**. `package-lock.json` e o Gradle wrapper são versionados.

---

## 3. Contrato do desktop

### 3.1 `package.json` e empacotamento

| Campo | Valor |
|---|---|
| `name` | `scrcpy-wifi-companion` |
| `version` | `0.1.0` |
| `main` | `src/main/main.js` |
| `engines.node` | `>=22.12.0` |
| `scripts.start` | `electron .` |
| `scripts.test` | `node --test test/` |
| `scripts.fetch:scrcpy` | `node scripts/fetch-scrcpy.mjs` |
| `scripts.bundle:apk` | `node scripts/bundle-apk.mjs` |
| `scripts.dist:win` | `electron-builder --win nsis --x64` |
| `scripts.dist:dir` | `electron-builder --dir` (smoke test) |
| `devDependencies` | `electron@45.7.0`, `electron-builder@26.18.0` |
| `dependencies` | **nenhuma** (runtime zero) |
| módulo | CommonJS (`require`) em main/preload/core; renderer em `<script type="module">` ou IIFE — escolher um e manter |

`electron-builder.yml` (contrato):
- `appId: com.douglas565.scrcpywificompanion`
- `productName: Scrcpy Wi-Fi Companion`
- `artifactName: ScrcpyWifiCompanion-Setup-${version}.${ext}`
- `directories.output: dist`
- `files`: `src/**`, `package.json`, `LICENSE`
- `extraResources`: `vendor/scrcpy-win64-v5.1 → vendor/scrcpy`; `resources/companion.apk → companion.apk`; `resources/icon.ico → icon.ico`
- `win`: `target: nsis`, `arch: [x64]`, `icon: resources/icon.ico`
- `nsis`: `oneClick: false`, `perMachine: false`, `allowToChangeInstallationDirectory: true`, `createDesktopShortcut: true`, `shortcutName: Scrcpy Wi-Fi`, `artifactName: ScrcpyWifiCompanion-Setup-${version}.${ext}`
- `asar: true` (o vendor fica fora do asar via `extraResources`)
- `publish: null` (sem publish)

`scripts/fetch-scrcpy.mjs`: baixa `scrcpy-win64-v5.1.zip` da URL do `toolchain.lock.json`, confere tamanho e SHA‑256 (`c605b06a…78d4`), extrai para `desktop/vendor/scrcpy-win64-v5.1/`, falha com exit ≠ 0 se divergir. `scripts/verify-checksums.mjs` revalida os arquivos extraídos (inclui `scrcpy-server` SHA `7adb82c9…c1739`). `scripts/bundle-apk.mjs`: copia `android/app/build/outputs/apk/debug/app-debug.apk` para `desktop/resources/companion.apk` (falha se não existir).

### 3.2 `src/main/env.js` — caminhos e ambiente

| Função | Contrato |
|---|---|
| `getPaths(app)` | `{ userData, configFile, logsDir, vendorDir, apkPath, isPackaged }`. Packaged: `vendorDir = path.join(process.resourcesPath,'vendor','scrcpy')`, `apkPath = path.join(process.resourcesPath,'companion.apk')`. Dev: `desktop/vendor/scrcpy-win64-v5.1`, `desktop/resources/companion.apk`. |
| `buildAdbEnv({ userData, adbPort, vendorDir, baseEnv })` | Cópia de `process.env` + `ANDROID_USER_HOME=<userData>/android` + `ANDROID_ADB_SERVER_PORT=<adbPort>` + `ADB_MDNS=1` + `ADB_MDNS_OPENSCREEN=0` + `PATH=<vendorDir>${path.delimiter}` + PATH original. Nunca loga o env completo. |
| `pickAdbPort(preferred)` | Testa bind TCP em `127.0.0.1` de `preferred`, depois fallbacks `[5038,5039,5040]`; retorna o primeiro livre. Se todos ocupados → erro `E_ADB_PORT`. |
| `getVendorBinaries(vendorDir)` | `{ adb: vendorDir/adb.exe, scrcpy: vendorDir/scrcpy.exe, server: vendorDir/scrcpy-server }` + checagem de existência (erro `E_SCRCPY_MISSING`/`E_ADB_MISSING`). |

### 3.3 Módulos core (assinaturas e tipos)

> Tipos em JSDoc/TS‑like para documentação. Implementação livre desde que o contrato externo seja respeitado.

#### `core/adb.js`
```ts
type RunResult = { code: number; stdout: string; stderr: string; timedOut: boolean };

class AdbClient {
  constructor(opts: { adbPath: string; env: Record<string,string>; defaultTimeoutMs?: number });
  run(args: string[], opts?: { timeoutMs?: number; input?: string }): Promise<RunResult>;
  version(): Promise<{ version: string; build: string; raw: string }>;
  startServer(): Promise<void>;                       // 'adb start-server'
  serverStatus(): Promise<{ version: string; mdnsEnabled: boolean; mdnsBackend: string }>;
  mdnsCheck(): Promise<{ ok: boolean; daemon: string }>;
  mdnsServices(): Promise<string>;                    // stdout cru
  pair(endpoint: string, code: string): Promise<{ ok: boolean; guid?: string; message: string }>;
  connect(endpoint: string): Promise<{ ok: boolean; message: string }>;
  disconnect(endpoint?: string): Promise<void>;
  devices(): Promise<string>;                         // stdout cru de `adb devices -l`
  getState(serial: string): Promise<'device'|'offline'|'unauthorized'|'unknown'>;
  shell(serial: string, args: string[], opts?: { timeoutMs?: number }): Promise<RunResult>;
  install(serial: string, apkPath: string): Promise<{ ok: boolean; message: string }>;
}
```
Regras:
- Todas as chamadas usam `spawn(adbPath, args, { env, windowsHide: true, shell: false })`.
- `pair`: `adb pair <endpoint> <code>` (código como argumento; nunca logar). Considera `ok` quando `code===0` **ou** stdout casa `/Successfully paired/i`. Se stdout/stderr casar `/Failed: Wrong password|wrong pairing code|protocol fault|error: protocol fault/i` → `ok:false` com `code:'PAIR_CODE_INVALID'`. Se `/No such device|failed to resolve|Connection refused|timed out|No route/i` → `code:'PAIR_UNREACHABLE'`.
- `connect`: `ok` quando stdout casa `/connected to|already connected to/i`. Timeout 15 s.
- `shell`: sempre `['-s', serial, 'shell', ...args]`.
- `run`: em timeout, mata o processo (SIGKILL/taskkill) e retorna `timedOut:true`.

#### `core/mdnsParser.js`
```ts
type MdnsServiceType = 'pairing' | 'connect' | 'legacy' | 'other';
type MdnsService = { name: string; type: MdnsServiceType; host: string; port: number; raw: string };

function parseMdnsServices(stdout: string): MdnsService[];
function pickServices(services: MdnsService[], lastHost?: string | null): { pairing: MdnsService | null; connect: MdnsService | null; legacy: MdnsService | null };
```
Regras de parsing:
1. Ignorar a linha `List of discovered mdns services` e linhas vazias.
2. Quebrar por espaços/tabs (`/\s+/`), `trim()`.
3. Tipo = token que casa `/^_(adb|adb-tls-pairing|adb-tls-connect)\._tcp\.?$/`; mapear `_adb-tls-pairing`→`pairing`, `_adb-tls-connect`→`connect`, `_adb`→`legacy`, outros→`other`.
4. Endpoint = **último** token; precisa casar `/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3}):(\d{1,5})$/` com octetos 0–255 e porta 1–65535. IPv6 não é emitido por `adb mdns services` (documentado); se aparecer, ignorar linha.
5. `name` = primeiro token. Linhas inválidas são ignoradas (nunca lançar).
6. Se houver mais de um serviço do mesmo tipo, manter o **último válido**.
7. `pickServices`: se `lastHost` informado e houver serviço com `host === lastHost`, prefere‑o; senão o último válido.

#### `core/devicesParser.js`
```ts
type AdbState = 'device' | 'offline' | 'unauthorized' | 'no_permissions' | 'authorizing' | 'other';
type AdbDevice = { serial: string; state: AdbState; model?: string; product?: string; device?: string; transportId?: string };

function parseDevices(stdout: string): AdbDevice[];
function findTargetSerial(devices: AdbDevice[], svc?: { name: string; host: string; port: number } | null): string | null;
function hasAmbiguousDevices(devices: AdbDevice[]): boolean;
```
Regras:
- Ignorar `List of devices attached`, linhas vazias, linhas iniciadas por `*` (daemon) e `adb: ...`.
- Separar serial do estado por `/\s+/`; estado = segundo token; mapear `no permissions` (linha pode conter `no permissions (...)`) → `no_permissions`; desconhecido → `other`.
- Campos `-l` (`model:`, `product:`, `device:`, `transport_id:`) extraídos por regex `/(\w+):(\S+)/` no restante.
- `findTargetSerial`: (a) entre `state==='device'`, casar `serial === svc.name`, `serial === svc.name + '.'`, `serial.startsWith(svc.name)` ou `serial === host:port`; (b) se exatamente um `device` → esse; (c) senão `null`.
- `hasAmbiguousDevices`: `devices.filter(d => d.state === 'device').length > 1` sem casamento único.

#### `core/backoff.js`
```ts
function backoffDelaySeconds(attempt: number): number; // 1→1, 2→2, 3→4, 4→8, 5→16, >=6→30; attempt<1→1
```

#### `core/stateMachine.js`
```ts
type AppState = 'DESCONECTADO'|'DESCOBERTO'|'PAREANDO'|'CONECTADO'|'TRANSMITINDO'|'RECONEXIONANDO'|'ERRO';
type EventName = 'SERVICE_FOUND'|'SCAN_EMPTY'|'USER_PAIR'|'USER_CONNECT'|'PAIR_OK'|'CONNECT_OK'|
  'PAIR_FAIL'|'PAIR_CANCEL'|'TIMEOUT'|'AUTO_START_MIRROR'|'USER_START_MIRROR'|'SCRCPY_EXIT'|'SCRCPY_STARTED'|
  'LINK_LOST'|'USER_STOP_MIRROR'|'USER_DISCONNECT'|'RETRY_FAIL'|'USER_STOP'|'USER_RETRY'|'USER_MANUAL_ENDPOINT'|
  'USER_CANCEL'|'FATAL';
type EffectName = 'CONNECT_NOW'|'CONNECT_MANUAL'|'OPEN_PAIR_FLOW'|'CONNECT_AFTER_PAIR'|'CANCEL_PAIR'|
  'LOAD_DEVICE_INFO'|'START_SCRCPY'|'STOP_SCRCPY'|'SCHEDULE_RETRY'|'CANCEL_RETRY'|'ADB_DISCONNECT'|
  'START_DISCOVERY'|'STOP_DISCOVERY'|'EMIT_ERROR';

type SmContext = {
  attempt: number;              // tentativa atual de reconexão (1..maxAttempts)
  phase: 'first-connect'|'reconnect'|'pair'|null;
  resumeMirror: boolean;        // true se estava TRANSMITINDO quando caiu
  pairFailures: number;
  maxAttempts: number;
  lastErrorCode: string | null;
  fatal: boolean;
};

function createStateMachine(opts?: { maxAttempts?: number; initial?: AppState }): {
  getState(): AppState;
  getContext(): SmContext;
  send(event: EventName, payload?: Record<string, unknown>): { state: AppState; effects: EffectName[]; changed: boolean };
  snapshot(): { state: AppState; context: SmContext };
  reset(): void;
};
```
A tabela de transições é a da ADR §6.2. Regras extras:
- Evento não previsto no estado atual: ignorado (`changed:false`, sem efeito).
- `PAIR_FAIL` com `reason:'code_invalid'` incrementa `pairFailures`; ao chegar a 3 → `ERRO` (`E_PAIR_FAILED`). `reason:'expired'` → `ERRO` (`E_PAIR_EXPIRED`).
- `RETRY_FAIL`: se `attempt < maxAttempts` → incrementa `attempt`, `SCHEDULE_RETRY`; senão → `ERRO` (`E_LINK_LOST`), `fatal:false`.
- `CONNECT_OK` saindo de `RECONEXIONANDO` com `resumeMirror` → `TRANSMITINDO` + `START_SCRCPY`; sem `resumeMirror` → `CONECTADO` (+ `AUTO_START_MIRROR` se `autoStart`).
- `FATAL` sempre → `ERRO` com `fatal:true`.
- `USER_RETRY` em `ERRO`: só transita se `fatal===false` (erros fatais: `E_ANDROID_OLD`, `E_SCRCPY_MISSING`, `E_ADB_MISSING`, `E_APK_MISSING`).
- `USER_STOP` de qualquer estado → `DESCONECTADO`, zera `attempt`, `resumeMirror=false`, efeitos `CANCEL_RETRY`+`STOP_SCRCPY` (se aplicável)+`STOP_DISCOVERY` (se desligou a descoberta manual).

#### `core/pairing.js`
```ts
function isValidPairCode(code: string): boolean;      // /^\d{6}$/
function isValidEndpoint(endpoint: string): boolean;  // IPv4:port válido ou hostname RFC1123 + porta 1-65535
function isValidHost(host: string): boolean;          // IPv4 válido ou hostname RFC1123 (sem espaço, sem '/')
function isValidPort(port: number|string): boolean;   // inteiro 1..65535
async function pairAndConnect(deps: { adb: AdbClient }, args: { pairingEndpoint: string; connectEndpoint?: string|null; code: string }): Promise<{ ok: boolean; serial?: string; errorCode?: string }>;
```
`pairAndConnect`: valida entrada (erro `E_PAIR_CODE` se inválido); executa `adb.pair`; se ok, resolve o serial via `adb.devices()` + `findTargetSerial` (com `svc` do connect service, se houver); se ainda não houver `device`, executa `adb.connect(connectEndpoint)`; reconsulta `adb.devices()`; retorna serial ou `E_CONNECT_FAILED`/`E_UNAUTHORIZED`.

#### `core/connector.js`
```ts
async function ensureConnected(deps: { adb: AdbClient }, args: { connectService: { name: string; host: string; port: number } | null; lastHost?: string | null }): Promise<{ ok: boolean; serial?: string; errorCode?: string }>;
```
Ordem: (1) `adb.devices()`; se `findTargetSerial` com o serviço → ok; (2) se `connectService` → `adb.connect(host:port)` (timeout 15 s) → reconsulta devices; (3) se devices mostra `unauthorized` → `E_UNAUTHORIZED`; (4) `E_CONNECT_FAILED`. Antes de conectar, checar `androidSdk` do alvo: se `< 30` → `E_ANDROID_OLD`.

#### `core/scrcpyRunner.js`
```ts
type AudioPreference = 'auto'|'playback'|'output'|'none';
type AudioCodec = 'auto'|'opus'|'aac';
function selectAudioArgs(opts: { sdk: number; preference: AudioPreference; keepAudioOnPhone: boolean; codec: AudioCodec; forceNoAudio?: boolean }): string[];
function buildScrcpyArgs(opts: { serial: string; sdk: number; audio: { preference: AudioPreference; keepAudioOnPhone: boolean; codec: AudioCodec }; video: { maxSize: number; bitRate: string }; windowTitle: string }): string[];
function classifyScrcpyFailure(lines: string[]): 'audio_opus' | 'audio_capture' | 'none';

class ScrcpyRunner extends EventEmitter {
  constructor(opts: { scrcpyPath: string; env: Record<string,string>; logger: Logger });
  start(opts: { serial: string; sdk: number; audio: {...}; video: {...}; windowTitle: string }): Promise<void>;
  stop(): Promise<void>;
  get running(): boolean;
  get pid(): number | null;
}
```
`selectAudioArgs` (regras da ADR §8):
- `preference==='none'` ou `sdk<30` → `['--no-audio']`.
- `forceNoAudio` → `['--no-audio']`.
- `preference==='auto'`: `sdk>=33` → fonte `playback`; `sdk` 30–32 → `output`.
- `preference==='playback'` com `sdk<33` → cai para `output` (o chamador registra aviso).
- Fonte `playback`: `['--audio-source=playback']` + (`keepAudioOnPhone ? ['--audio-dup'] : []`).
- Fonte `output`: `['--audio-source=output']`.
- Codec: `auto` → nada; `opus` → `--audio-codec=opus`; `aac` → `--audio-codec=aac`.

`buildScrcpyArgs` base: `['-s', serial, ...audioArgs, '--window-title', windowTitle, '--video-bit-rate', bitRate]` + (`maxSize>0 ? ['--max-size', String(maxSize)] : []`). Ordem estável (teste por snapshot).

`ScrcpyRunner.start`: `spawn(scrcpyPath, args, { env, windowsHide: true, shell: false })`; emite `line` (stdout/stderr linha a linha, já sem ANSI), `started` quando linha casar `/^INFO: Device:/` **ou** após 4000 ms vivo (o que vier primeiro), `exit` com `{code, signal, uptimeMs}`. `classifyScrcpyFailure`:
- `/Failed to initialize audio\/opus|Failed to initialize audio.*opus/i` → `audio_opus`;
- `/Failed to (initialize|capture) audio|Could not capture audio|Audio capture failed/i` → `audio_capture`;
- senão `none`.
`stop()`: envia `child.kill()`; se em 3 s não sair → `taskkill /PID <pid> /T /F` (Windows) e aguarda; nunca deixa processo órfão.

#### `core/configStore.js`
```ts
type Config = { /* ver 3.7 */ };
const DEFAULT_CONFIG: Config;
function loadConfig(filePath: string): { config: Config; recovered: boolean };
function saveConfig(filePath: string, config: Config): void;   // tmp + rename atômico
function applyPatch(config: Config, patch: unknown): Config;    // whitelist + validação + coerção
```
Regras: grava em `<file>.tmp` e `fs.renameSync`; se o JSON estiver corrompido, renomeia para `<file>.corrupt-<ts>.json`, retorna defaults (`recovered:true`); chaves desconhecidas são descartadas; nunca persistir `code`/`pin`/`token`.

#### `core/logger.js` e `core/sanitize.js`
```ts
function sanitize(input: string): string;
function createLogger(opts: { dir: string; maxBytes?: number; maxFiles?: number }): Logger;
interface Logger { info(msg, data?); warn(msg, data?); error(msg, data?); debug(msg, data?); child(module: string): Logger; recent(n?: number): LogLine[]; flush(): void; close(): void; }
type LogLine = { ts: string; level: 'debug'|'info'|'warn'|'error'; module: string; msg: string; data?: string };
```
- Arquivo `logs/companion.log` (JSONL), rotação 1 MB × 3 (`companion.log.1`, `.2`).
- `sanitize` (pura), nesta ordem: (1) remover ANSI `\x1b\[[0-9;]*[A-Za-z]`; (2) `gh[pousr]_[A-Za-z0-9_]{20,}` e `github_pat_[A-Za-z0-9_]{20,}` → `‹token›`; (3) `(?i)bearer\s+[A-Za-z0-9._\-]+` → `Bearer ‹token›`; (4) se a linha casar `/pair|c[oó]digo|pairing/i`, substituir `\b\d{6}\b` → `••••••`; (5) substituir `\b\d{6}\b` em linhas de `adb pair` sempre; (6) remover caracteres de controle (`\x00-\x08\x0b\x0c\x0e-\x1f`); (7) truncar em 2000 chars com `…[+N]`.
- `logger.recent(n)` mantém ring buffer em memória (200 linhas) para a UI.

#### `core/errors.js` / `core/strings.js`
- `errors.js`: catálogo `ERRORS[code] = { code, title, detail, hint?, fatal, actions: ('RETRY'|'MANUAL_ENDPOINT'|'PAIR'|'OPEN_LOGS'|'INSTALL_COMPANION')[] }` com os textos da seção 3.9.
- `strings.js`: dicionário pt‑BR da seção 3.8 (`STATES_UI[state] = { title, body, status, primary?, secondary?, hint? }`), com interpolação simples `{chave}`.

#### `core/orchestrator.js`
```ts
type StateSnapshot = {
  state: AppState;
  since: string;                       // ISO
  phase: 'first-connect'|'reconnect'|'pair'|null;
  discovery: { active: boolean; lastScanAt: string | null; services: MdnsService[] };
  device: null | { serial: string; host?: string; port?: number; model?: string; androidSdk?: number; androidRelease?: string; endpoint?: string };
  pairing: null | { endpoint: string | null; busy: boolean; errorCode?: string };
  reconnect: null | { attempt: number; maxAttempts: number; nextRetryMs: number; lastErrorCode: string | null };
  scrcpy: null | { pid: number; audioSource: 'playback'|'output'|'none'; audioDup: boolean; startedAt: string };
  companion: { installed: boolean | null; permissionGranted: boolean | null; packageName: string };
  error: null | { code: string; title: string; detail: string; hint?: string; actions: string[] };
  warnings: string[];                  // ex.: 'AUDIO_FALLBACK_OUTPUT', 'AUDIO_DISABLED'
  logs: LogLine[];
};

class Orchestrator extends EventEmitter {
  constructor(deps: { adb: AdbClient; runner: ScrcpyRunner; store: ConfigStore; logger: Logger; paths: Paths; clock?: () => number });
  init(): Promise<StateSnapshot>;
  getSnapshot(): StateSnapshot;
  setDiscovery(active: boolean): Promise<void>;
  requestConnect(service?: MdnsService | null): Promise<void>;      // "Procurar" / "Parear" já conectado
  requestPair(args: { endpoint?: string; host?: string; port?: number; code: string }): Promise<void>;
  requestManualEndpoint(args: { host: string; port: number }): Promise<void>;
  requestStartMirror(): Promise<void>;
  requestStopMirror(): Promise<void>;
  requestDisconnect(): Promise<void>;
  requestRetry(): Promise<void>;
  requestStop(): Promise<void>;                                      // cancela tudo (botão Parar)
  installCompanion(): Promise<{ ok: boolean; installed: boolean; granted: boolean; errorCode?: string; log: string }>;
  updateConfig(patch: unknown): Config;
  shutdown(): Promise<void>;
}
```
Comportamento:
- `init()`: carrega config, garante paths, `adb.startServer()`, `mdnsCheck()`, checa binários e APK, inicia loop de descoberta se `ui.autoDiscover` (sempre true no v1). Emite `state` (throttle 250 ms) e `log`.
- Loop de descoberta (timer 3 s): enquanto estado em `DESCONECTADO`/`DESCOBERTO`: chama `adb.mdnsServices()` e `parseMdnsServices`; atualiza `discovery.services`; `SERVICE_FOUND`/`SCAN_EMPTY` (contador de misses ≥2 → `SCAN_EMPTY`). Se `SERVICE_FOUND` com `connect` e `lastHost`/já pareado (heurística: existe connect service e o adb auto‑connect costuma resolver; tentar sempre) → `requestConnect`.
- Em `CONECTADO`: poll 2 s de `adb.getState(serial)`; quando `device` e `mirror.autoStart` → agenda `AUTO_START_DELAY_MS` → `requestStartMirror`.
- `requestStartMirror`: lê `androidSdk`, escolhe args, `runner.start(...)`; trata `audio_opus` → reinicia com `--audio-codec=aac`; `audio_capture` → reinicia com `output`; se ainda falhar → `--no-audio` + warning `AUDIO_DISABLED`. Em `SCRCPY_STARTED` → `TRANSMITINDO`. Se `runner` sair com código ≠ 0 ou antes de `started` → `SCRCPY_EXIT`/`LINK_LOST` → `RECONEXIONANDO` (se `mirror.autoReconnect`), senão `ERRO` (`E_SCRCPY_EXIT`).
- Em `TRANSMITINDO`: poll 3 s `getState`; `≠ device` → `LINK_LOST`; `runner` emite `exit` → `SCRCPY_EXIT` (se parada não foi do usuário).
- `RECONEXIONANDO`: executa tentativa: varredura mDNS (3 s poll) → `ensureConnected`; sucesso → `CONNECT_OK`; falha → `RETRY_FAIL` e `SCHEDULE_RETRY` (backoff). `SCHEDULE_RETRY` arma timer com `backoffDelaySeconds(attempt)*1000`. `nextRetryMs` no snapshot = tempo restante (atualizado a cada 250 ms ou regenerado no tick).
- `requestManualEndpoint`: valida host/porta; guarda `lastHost` só após sucesso; chama `ensureConnected` com `connectService` sintético `{name:'', host, port}`.
- `installCompanion()`: exige estado `CONECTADO`/`TRANSMITINDO`; `adb.install(serial, apkPath)` → `adb.shell(serial, ['pm','grant',PACKAGE,'android.permission.WRITE_SECURE_SETTINGS'])` → verifica com `adb.shell(serial, ['dumpsys','package',PACKAGE])` procurando `WRITE_SECURE_SETTINGS: granted=true`; atualiza `companion` no snapshot; erros `E_APK_MISSING`/`E_INSTALL_FAILED`/`E_GRANT_FAILED`.
- `shutdown()`: para timers, mata scrcpy, `adb.disconnect`? não (deixa conexão para o SO; opcional), fecha logger.

### 3.4 IPC (preload ↔ main)

`src/preload/preload.js` expõe `window.companion` (contextBridge) com **somente**:

| Método (renderer→main) | Canal | Payload | Retorno |
|---|---|---|---|
| `bootstrap()` | `app:bootstrap` | — | `{ snapshot, config, versions: {app, scrcpy, adb, electron}, platform, apkAvailable }` |
| `onState(cb)` | `state:update` (main→renderer) | `StateSnapshot` | `() => void` (unsubscribe) |
| `onLog(cb)` | `log:line` | `LogLine` | `() => void` |
| `scan(active)` | `app:scan` | `boolean` | `void` |
| `pair({endpoint?, host?, port?, code})` | `app:pair` | `code` 6 dígitos; endpoint OU host+port | `{ ok, errorCode? }` |
| `connect(serial?)` | `app:connect` | `string?` | `{ ok, errorCode? }` |
| `connectManual({host, port})` | `app:connect-manual` | host, porta | `{ ok, errorCode? }` |
| `startMirror()` | `app:start-mirror` | — | `void` |
| `stopMirror()` | `app:stop-mirror` | — | `void` |
| `disconnect()` | `app:disconnect` | — | `void` |
| `retry()` | `app:retry` | — | `void` |
| `stop()` | `app:stop` | — | `void` |
| `installCompanion()` | `app:install-companion` | — | `{ ok, installed, granted, errorCode?, log }` |
| `saveSettings(patch)` | `app:save-settings` | objeto parcial | `Config` |
| `openPath(target)` | `app:open-path` | `'logs' \| 'repo'` | `void` |
| `copyDiagnostics()` | `app:copy-diagnostics` | — | `string` (texto sanitizado copiado) |
| `openExternal(url)` | `app:open-external` | URL allowlist | `void` |

Validação no main (obrigatória, rejeitar com `{ok:false, errorCode:'E_BAD_REQUEST'}`):
- `code`: string `/^\d{6}$/`; nunca logar.
- `host`: `isValidHost`; `port`: inteiro 1–65535; `endpoint`: `isValidEndpoint`.
- `serial`: `/^[A-Za-z0-9.\-_:]+$/` e deve existir em `adb devices`.
- `patch`: apenas chaves do schema (3.7), tipos corretos; caso contrário ignora a chave.
- `openExternal`: somente `https://github.com/Genymobile/scrcpy` (docs) e `https://github.com/douglas565/scrcpy-wifi-companion`.

### 3.5 Segurança Electron (obrigatório)

`BrowserWindow`: `webPreferences: { preload, contextIsolation: true, nodeIntegration: false, sandbox: true, webSecurity: true, allowRunningInsecureContent: false }`. `will-navigate` bloqueado; `setWindowOpenHandler` → `deny` (links externos via IPC). CSP no `<meta>` do `index.html`: `default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'`. Sem `remote`, sem `eval`, sem `<script>` inline. `Menu` customizado pt‑BR (ou `Menu.setApplicationMenu(null)` + menu de janela mínimo: Sobre, Abrir logs, Sair). `singleInstanceLock`.

### 3.6 `window.js`

- Janela principal: `minWidth: 420`, `minHeight: 640`, `width: config.ui.window.width` (default 480), `height: config.ui.window.height` (default 760), `backgroundColor` conforme tema (`#0A1220` escuro / `#F4F7FB` claro), `show:false` até `ready-to-show`, `autoHideMenuBar: true`, `title: "Scrcpy Wi-Fi Companion"`, `icon`.
- Persistir largura/altura (debounce 500 ms) em `config.ui.window`, respeitando os mínimos.
- Diálogo nativo só onde especificado (seletor de APK não é necessário; APK é embutido).

### 3.7 Configuração persistida

Arquivo: `app.getPath('userData')/config.json` (`%APPDATA%\ScrcpyWifiCompanion\config.json` no Windows). Schema com defaults:

```json
{
  "schemaVersion": 1,
  "connection": {
    "adbPort": 5038,
    "mdnsPollMs": 3000,
    "connectTimeoutMs": 15000,
    "pairTimeoutMs": 30000,
    "maxAttempts": 12
  },
  "device": { "lastSerial": null, "lastHost": null, "lastModel": null },
  "mirror": {
    "autoStart": true,
    "autoReconnect": true,
    "resumeAfterReconnect": true,
    "maxSize": 1024,
    "videoBitRate": "8M",
    "audioSource": "auto",
    "keepAudioOnPhone": false,
    "audioCodec": "auto",
    "windowTitle": "Celular"
  },
  "ui": {
    "theme": "system",
    "autoDiscover": true,
    "window": { "width": 480, "height": 760 },
    "logOpen": false
  },
  "companion": { "packageName": "com.douglas565.scrcpywifi" }
}
```

Validação: `theme ∈ {system,light,dark}`; `audioSource ∈ {auto,playback,output,none}`; `audioCodec ∈ {auto,opus,aac}`; `maxSize ∈ {0,800,1024,1280,1600}`; `videoBitRate ∈ {'4M','8M','12M'}`; `maxAttempts` inteiro 1–30; `adbPort` 1024–65535; dimensões de janela ≥ [420,640]. `applyPatch` ignora chaves desconhecidas e valores inválidos (mantém o atual). **Proibido** persistir código de pareamento, PIN, tokens ou chaves.

### 3.8 Strings pt‑BR do desktop (por estado)

Tabela de `strings.js` (`{chave}` = interpolação):

| Estado | Campo | Texto |
|---|---|---|
| DESCONECTADO | title | `Vamos conectar seu celular` |
| | body | `Deixe o celular e o PC na mesma rede Wi-Fi. O app encontra o aparelho sozinho e inicia o espelhamento com vídeo e áudio.` |
| | status | `Desconectado · procurando na rede…` |
| | primary | `Procurar celular` |
| | secondary | `Inserir IP e porta` |
| | step1 | `Ligue a Depuração sem fio no celular` |
| | step2 | `Instale o app Scrcpy Wi-Fi no celular (só na primeira vez)` |
| | step3 | `Toque em “Procurar celular” — o resto é com a gente` |
| | discovery | `Procurando na rede…` / (após 12 s sem achar) `Ainda não achamos o celular. Confira a Depuração sem fio ou use “Inserir IP e porta”.` |
| DESCOBERTO | title | `Celular encontrado` |
| | body | `Encontramos {device} em {endpoint}. Toque em “Parear” para digitar o código de 6 números que aparece no celular.` |
| | status | `Celular encontrado na rede` |
| | primary | `Parear` |
| | secondary | `Inserir IP e porta` |
| PAREANDO | title | `Digite o código do celular` |
| | body | `No celular, abra Configurações → Sistema → Opções do desenvolvedor → Depuração sem fio → Parear dispositivo com código de pareamento. Digite os 6 números abaixo.` |
| | status | `Pareando…` |
| | field | `Código de 6 dígitos` |
| | helper | `O código aparece só enquanto a janela de pareamento estiver aberta no celular.` |
| | primary | `Parear e conectar` |
| | secondary | `Cancelar` |
| | connecting | `Código aceito. Conectando ao celular…` |
| CONECTADO | title | `Celular conectado` |
| | body | `Tudo pronto. {model} · Android {release} ({sdk}) · {endpoint}` |
| | status | `Conectado` |
| | primary | `Iniciar espelhamento` |
| | secondary | `Desconectar` |
| TRANSMITINDO | title | `Espelhando em tempo real` |
| | body | `Vídeo e áudio estão chegando do celular. Feche esta janela ou pare quando quiser.` |
| | status | `Transmitindo` |
| | badge.playback | `Áudio do celular` |
| | badge.output | `Áudio do celular` |
| | badge.playbackDup | `Som no celular + PC` |
| | badge.none | `Só vídeo` |
| | primary | `Parar espelhamento` |
| | secondary | `Desconectar` |
| RECONEXIONANDO | title | `Reconectando…` |
| | body | `A conexão caiu. Tentando de novo em {seconds}s (tentativa {attempt} de {max}).` |
| | bodyFirst | `Conectando ao celular… (tentativa {attempt} de {max})` |
| | status | `Reconectando…` |
| | primary | `Tentar agora` |
| | secondary | `Parar` |
| ERRO | title | `Algo saiu do caminho` |
| | body | (=`error.detail`) |
| | primary | `Tentar novamente` |
| | secondary | `Inserir IP e porta` |
| | tertiary | `Copiar diagnóstico` |

Textos auxiliares:

| Contexto | Texto |
|---|---|
| modal manual — título | `Inserir IP e porta` |
| modal manual — corpo | `Digite o endereço que aparece no app do celular, na seção “Endereço para o PC”.` |
| modal manual — campo IP | label `IP`, placeholder `192.168.0.23` |
| modal manual — campo Porta | label `Porta`, placeholder `41023` |
| modal manual — ações | `Conectar` / `Cancelar` |
| modal manual — erro IP | `Digite um IP válido, como 192.168.0.23.` |
| modal manual — erro porta | `A porta precisa estar entre 1 e 65535.` |
| pareamento — erro código | `Código inválido — confira os 6 números no celular.` |
| pareamento — erro expirado | `O pareamento expirou. Abra de novo “Parear dispositivo com código” no celular.` |
| card companheiro — título | `App companheiro` |
| card companheiro — não instalado | `Instale no celular para ele religar a depuração sem fio sozinho depois de reiniciar.` |
| card companheiro — botão | `Instalar app companheiro` |
| card companheiro — progresso | `Instalando o app…` → `Concedendo a permissão…` → `Verificando…` |
| card companheiro — sucesso | `App instalado e permissão concedida. Abra o Scrcpy Wi-Fi no celular e ligue “Religar após reiniciar”.` |
| card companheiro — instalado | `App companheiro instalado e com permissão.` |
| card companheiro — botão secundário | `Reinstalar` |
| configurações — título | `Configurações` |
| configurações — seção conexão | `Conexão` |
| configurações — autoStart | `Iniciar espelhamento automaticamente` |
| configurações — autoReconnect | `Reconectar automaticamente` |
| configurações — seção áudio | `Áudio` |
| configurações — fonte | `Fonte do áudio` (opções: `Automático`, `Capturar reprodução (Android 13+)`, `Saída do celular (Android 11+)`, `Sem áudio`) |
| configurações — keepAudio | `Manter o som no celular` (desabilitado se fonte ≠ playback; texto de apoio: `Disponível com “Capturar reprodução” no Android 13+.`) |
| configurações — codec | `Codec de áudio` (opções: `Automático`, `Opus`, `AAC`) |
| configurações — seção vídeo | `Vídeo` |
| configurações — tamanho | `Tamanho máximo` (opções: `Original`, `1280 px`, `1024 px`, `800 px`) |
| configurações — bitrate | `Taxa de bits` (opções: `12 Mbps`, `8 Mbps`, `4 Mbps`) |
| configurações — seção aparência | `Aparência` |
| configurações — tema | `Tema` (opções: `Sistema`, `Claro`, `Escuro`) |
| configurações — seção sobre | `Sobre` |
| configurações — versões | `App {app} · scrcpy {scrcpy} · adb {adb} · Electron {electron}` |
| aviso — fallback áudio | `Não foi possível capturar o áudio; seguindo só com vídeo.` |
| aviso — Android <11 | `Este celular precisa do Android 11 ou mais novo para depuração sem fio.` |
| aviso — pareamento necessário | `Este computador ainda não está pareado com o celular.` |
| logs — título | `Registro` |
| logs — vazio | `Nada por aqui ainda. Os eventos da conexão aparecem aqui.` |
| rodapé | `Versão {app} · scrcpy {scrcpy} · adb {adb}` |
| botão copiar | `Copiar` / `Copiado!` |
| tema — rótulo do botão | `Alternar tema` |

### 3.9 Catálogo de erros (`errors.js`)

| Código | Título | Detalhe | Dica | Fatal | Ações |
|---|---|---|---|---|---|
| `E_ADB_MISSING` | `O componente ADB não foi encontrado` | `A instalação não tem o adb.exe. Reinstale o Scrcpy Wi-Fi Companion.` | — | sim | `OPEN_LOGS` |
| `E_ADB_START` | `Não foi possível iniciar o ADB` | `O adb.exe não respondeu. Feche outros programas que usam ADB e tente de novo.` | — | não | `RETRY` |
| `E_ADB_PORT` | `As portas do ADB estão ocupadas` | `As portas 5038–5040 já estão em uso neste computador.` | `Feche outros programas de ADB e tente novamente.` | não | `RETRY` |
| `E_MDNS_DISABLED` | `A descoberta na rede está desativada` | `O ADB não conseguiu iniciar a descoberta mDNS (UDP 5353).` | `Permita o adb.exe no Firewall do Windows em redes privadas e tente de novo.` | não | `RETRY` |
| `E_PAIR_CODE` | `Código inválido` | `Use os 6 números exibidos no celular.` | — | não | — |
| `E_PAIR_FAILED` | `Não foi possível parear` | `O celular recusou o pareamento depois de 3 tentativas.` | `Confira o código e tente de novo.` | não | `RETRY` |
| `E_PAIR_EXPIRED` | `O pareamento expirou` | `A janela de pareamento do celular foi fechada ou o código mudou.` | `Abra de novo “Parear dispositivo com código” no celular.` | não | `PAIR` |
| `E_CONNECT_FAILED` | `O celular não aceitou a conexão` | `O celular apareceu na rede, mas não aceitou a conexão.` | `Veja se a Depuração sem fio continua ligada e se o celular está na mesma rede Wi-Fi.` | não | `RETRY`,`MANUAL_ENDPOINT` |
| `E_UNAUTHORIZED` | `O celular não reconhece este computador` | `A conexão chegou ao celular, mas ele pediu pareamento.` | `Pareie com o código de 6 números.` | não | `PAIR` |
| `E_ANDROID_OLD` | `Android antigo demais` | `Este celular precisa do Android 11 ou mais novo para depuração sem fio.` | `Atualize o Android ou use o cabo USB.` | sim | — |
| `E_DEVICE_BUSY` | `Mais de um celular na rede` | `Encontramos vários celulares conectados.` | `Desconecte os outros ou escolha o aparelho na lista.` | não | `RETRY` |
| `E_SCRCPY_MISSING` | `O scrcpy não foi encontrado` | `A instalação está incompleta (scrcpy.exe ausente).` | `Reinstale o Scrcpy Wi-Fi Companion.` | sim | `OPEN_LOGS` |
| `E_SCRCPY_EXIT` | `O espelhamento fechou inesperadamente` | `O scrcpy encerrou com erro: {lastLine}` | `Confira se o celular continua desbloqueado e na rede.` | não | `RETRY`,`MANUAL_ENDPOINT` |
| `E_LINK_LOST` | `Não foi possível reconectar` | `Tentamos {max} vezes sem sucesso.` | `Confira a rede Wi-Fi e a Depuração sem fio; depois toque em “Tentar novamente”.` | não | `RETRY`,`MANUAL_ENDPOINT` |
| `E_TIMEOUT` | `O tempo esgotou` | `O celular não respondeu a tempo.` | `Tente de novo.` | não | `RETRY` |
| `E_APK_MISSING` | `O app companheiro não está nesta versão` | `O arquivo companion.apk não foi encontrado na instalação.` | — | sim | `OPEN_LOGS` |
| `E_INSTALL_FAILED` | `Não foi possível instalar o app companheiro` | `O Android recusou a instalação: {lastLine}` | `Veja se há espaço no celular e se a Depuração sem fio está ligada.` | não | `RETRY` |
| `E_GRANT_FAILED` | `A permissão do app companheiro não foi concedida` | `O comando pm grant não teve efeito.` | `Rode o comando manualmente (aparece no app do celular).` | não | `RETRY` |
| `E_BAD_REQUEST` | `Pedido inválido` | `Os dados enviados não são válidos.` | — | não | — |

---

## 4. Design system e UI (resumo operacional)

> Fonte detalhada: `docs/ui/00-design-system.md`. Wireframes: `docs/ui/desktop-wireframes.md` e `docs/ui/android-wireframes.md`.

### 4.1 Tokens de cor

| Token (CSS var / Android color) | Claro | Escuro | Uso |
|---|---|---|---|
| `--bg` / `bg` | `#F4F7FB` | `#0A1220` | fundo da janela |
| `--surface` / `surface` | `#FFFFFF` | `#111C30` | cartões |
| `--surface-muted` | `#EDF2F9` | `#17253C` | campos, chips, log |
| `--border` | `#D6E0EC` | `#24344F` | bordas 1 px |
| `--border-strong` | `#B9C8DB` | `#33486B` | foco/hover |
| `--text` | `#101B2D` | `#E9EFF8` | texto principal |
| `--text-muted` | `#566579` | `#A6B6CC` | texto secundário |
| `--text-subtle` | `#7A889C` | `#8294AD` | legendas |
| `--primary` | `#0E7C74` | `#45D6C7` | ação primária/status conectado |
| `--primary-hover` | `#0A665F` | `#6BE3D6` | hover |
| `--primary-pressed` | `#084F4A` | `#2CB3A6` | pressed |
| `--on-primary` | `#FFFFFF` | `#052622` | texto sobre primário |
| `--primary-soft` | `#E3F4F2` | `#0F2F32` | fundo de chip |
| `--accent` | `#2563EB` | `#7FB0FF` | links/foco |
| `--success` | `#127A52` | `#4CD68F` | transmitindo |
| `--success-soft` | `#E4F6EC` | `#0F2E24` | fundo |
| `--warning` | `#A45A05` | `#F2B24C` | pareando/reconectando |
| `--warning-soft` | `#FDF1DC` | `#33260E` | fundo |
| `--danger` | `#B3261E` | `#FF7B72` | erro |
| `--danger-soft` | `#FCE8E6` | `#3A1615` | fundo |
| `--info` | `#1E5FBF` | `#8AB4F8` | descoberto/azul |
| `--info-soft` | `#E6EFFB` | `#13263F` | fundo |
| `--focus` | `#2563EB` | `#8AB4F8` | anel de foco |
| `--overlay` | `rgba(8,16,30,.45)` | `rgba(0,0,0,.6)` | modal |

Mapa de estado → cor: DESCONECTADO `text-muted`; DESCOBERTO `info`; PAREANDO `warning`; CONECTADO `primary`; TRANSMITINDO `success`; RECONEXIONANDO `warning`; ERRO `danger`. **Nunca usar só cor**: sempre ícone + rótulo.

### 4.2 Tipografia, espaçamento, raio, sombra, movimento

| Token | Valor |
|---|---|
| Fonte UI (desktop) | `"Segoe UI Variable Text", "Segoe UI", "Noto Sans", system-ui, sans-serif` |
| Fonte títulos (desktop) | `"Segoe UI Variable Display", "Segoe UI", "Noto Sans", sans-serif` |
| Fonte mono | `"Cascadia Mono", Consolas, "JetBrains Mono", ui-monospace, monospace` |
| Android | Roboto (Material 3), `fontFamily` padrão; sem fonte customizada |
| `--fs-display` | 26 px / 32 px, 700 (desktop h1); Android `displaySmall` 28 sp |
| `--fs-title` | 19 px / 26 px, 650; Android `headlineSmall` 22 sp |
| `--fs-heading` | 15 px / 22 px, 600; Android `titleMedium` 16 sp |
| `--fs-body` | 14 px / 20 px, 400; Android `bodyMedium` 14 sp |
| `--fs-small` | 12.5 px / 18 px, 400; Android `bodySmall` 12 sp |
| `--fs-micro` | 11 px / 16 px, 600, `letter-spacing: .04em`, maiúsculas |
| `--fs-mono` | 13 px / 20 px |
| Espaçamento | 4, 8, 12, 16, 20, 24, 32, 40 px (grid 4; Android 4 dp) |
| Raio | `--r-sm 8px`, `--r-md 12px`, `--r-lg 18px`, `--r-pill 999px` |
| Sombra | `0 1px 2px rgba(8,16,30,.08), 0 8px 24px rgba(8,16,30,.10)` (claro); `0 1px 2px rgba(0,0,0,.4), 0 8px 24px rgba(0,0,0,.45)` (escuro) |
| Movimento | 160 ms `cubic-bezier(.2,0,0,1)`; spinner 900 ms linear; pulsar de status 1.6 s ease-in-out |
| Foco | anel 2 px `--focus` + offset 2 px, nunca removido sem substituto |
| Alvo de toque | Android ≥48 dp; desktop botões ≥44 px de altura |

### 4.3 Componentes (desktop)

- **Header (48 px)**: marca "◉ Scrcpy Wi-Fi", botões ícone (tema, configurações). Em < 520 px, só ícones.
- **StatusPill**: bolinha + rótulo; variantes por estado; `aria-live="polite"`.
- **Card**: `surface`, borda 1 px, raio `--r-lg`, padding 20 px (16 px em compacto), sombra.
- **PrimaryButton**: fundo `--primary`, texto `--on-primary`, altura 48 px, raio `--r-md`, largura total em compacto; estado `loading` com spinner + texto.
- **SecondaryButton**: contorno `--border-strong`, fundo transparente; altura 44 px.
- **GhostButton / LinkButton**: para "Copiar", "Reinstalar".
- **CodeInput**: 6 caixas (desktop) ou 1 campo mono com `letter-spacing:.3em` (compacto); `inputmode="numeric"`, `maxlength=6`, aceita colar 6 dígitos; botão primário habilita com 6 dígitos.
- **EndpointRow**: mono, `word-break: break-all`, botão Copiar.
- **StepList**: números em círculo `--primary-soft`, texto 14 px.
- **Banner**: variantes info/warning/danger com ícone e até 2 ações.
- **LogPanel**: mono 12 px, fundo `--surface-muted`, altura 160 px, scroll, "Copiar diagnóstico".
- **Switch**: 44×26 px, trilho `--primary` quando ligado; label clicável.
- **Modal**: overlay, card 360 px max, foco preso (focus trap), fecha com Esc/Cancelar.
- **Toast**: canto inferior, 3 s, `role="status"`.
- **Ilustrações**: SVG inline leves (telefone + ondas Wi‑Fi) por estado; não usar imagens pesadas.

### 4.4 Layout, breakpoints e responsividade (desktop)

- **Janela mínima: 420×640**, sem rolagem horizontal e sem cortes. Default 480×760.
- Breakpoints: `compact` 420–719 px; `medium` 720–1023 px; `wide` ≥1024 px.
- `compact`: coluna única; padding lateral 16 px; header 48 px; título 22–24 px; botões full‑width; log recolhido (expansível); modal ocupa 100% − 24 px.
- `medium`: coluna única centralizada, largura máx. 640 px; padding 24 px.
- `wide`: grid `minmax(380px, 440px) 1fr`, gap 24 px; coluna esquerda = estado/ações; direita = cartão do aparelho + registro/configurações; conteúdo máx. 1120 px centralizado.
- Regras: `overflow-x: hidden` no body; nenhum elemento com largura fixa > 100%; texto quebra (`overflow-wrap:anywhere` em endpoints e código); imagens `max-width:100%`; alturas mínimas em vez de fixas; zoom do Electron 100–200% sem clipping (testar 200% em 420×640 → vira coluna única, scroll vertical permitido).
- Estrutura vertical (compacto): Header → Status/hero → Conteúdo do estado → Ações → Cartões auxiliares (companheiro, etapas) → Registro colapsável → Rodapé.
- Scroll vertical é permitido; **horizontal nunca**.

### 4.5 Checklist de responsividade (desktop — verificar todos)

- [ ] 420×640, 480×760, 720×800, 1024×768, 1440×900: sem scroll horizontal, sem texto cortado, sem sobreposição.
- [ ] Zoom 200% em 420×640: tudo acessível por scroll vertical; botões continuam clicáveis.
- [ ] Endpoints longos (`192.168.100.123:65535`) quebram linha e o botão Copiar permanece visível.
- [ ] Log com linhas de 2000 chars não estica a largura (wrap + scroll vertical interno).
- [ ] Modal em 420 px cabe com margem de 12 px e botões empilhados.
- [ ] Tema claro e escuro em todos os estados (contraste AA).
- [ ] `prefers-reduced-motion`: sem pulsar/spinner animado (usar texto "…").
- [ ] Fontes do sistema ausentes caem para `system-ui` sem quebrar layout.
- [ ] Textos em pt‑BR: nenhum rótulo em inglês visível (exceto nomes próprios: Android, Wi‑Fi, scrcpy, ADB, Electron).

### 4.6 Checklist de acessibilidade (desktop e Android)

- [ ] Contraste ≥4.5:1 para texto normal e ≥3:1 para texto grande/ícones (tokens acima já validados; revalidar se mudar cor).
- [ ] Foco visível em todos os interativos (2 px, offset 2 px); ordem de Tab lógica (header → estado → ações → auxiliares → rodapé).
- [ ] Todo botão ícone tem `aria-label`/`contentDescription`; ícones decorativos `aria-hidden`.
- [ ] `aria-live="polite"` na StatusPill e no banner de reconexão; mensagens de erro com `role="alert"` e `aria-describedby` no campo.
- [ ] Campo de código: `inputmode="numeric"`, `autocomplete="off"`, aceita colar; Enter envia quando completo; erro não apaga o valor.
- [ ] Modal: focus trap, Esc fecha, foco retorna ao botão de origem.
- [ ] Não depender só de cor (ícone + texto em todos os estados).
- [ ] `prefers-color-scheme` e `prefers-reduced-motion` respeitados; tema manual disponível.
- [ ] Android: alvos ≥48 dp; `TalkBack` anuncia mudanças de status (`announceForAccessibility`/`liveRegion`); suporta `fontScale` até 1,3× sem corte; landscape não quebra (scroll).
- [ ] Teclado desktop: Tab/Shift+Tab, Enter, Espaço, Esc; atalho `Ctrl+,` abre Configurações (opcional) e `Ctrl+L` alterna o Registro.

---

## 5. Contrato do APK companheiro

### 5.1 Identidade e build

| Item | Valor |
|---|---|
| applicationId / namespace | `com.douglas565.scrcpywifi` |
| app label | `Scrcpy Wi-Fi` |
| versionName / versionCode | `0.1.0` / `1` (versionName sincronizado com `desktop/package.json`) |
| minSdk / targetSdk / compileSdk | `30` / `36` / `36` |
| Kotlin | 2.2.21; JVM target 17 |
| UI | XML Views + Material Components 1.14.0 (sem Compose) |
| APK de saída | `android/app/build/outputs/apk/debug/app-debug.apk` (assinado com debug keystore; sideload) |
| Nome do artefato CI | `scrcpy-wifi-companion-0.1.0-debug.apk` |
| Locale | pt‑BR como `values/` default (sem traduções) |

`android/app/build.gradle.kts`: `applicationId`, `versionCode`, `versionName`, `compileSdk 36`, `defaultConfig { minSdk 30; targetSdk 36 }`, `compileOptions`/`kotlinOptions` Java 17, `buildFeatures { viewBinding = true }`, `dependencies` do `libs.versions.toml`, `testImplementation("junit:junit:4.13.2")`. `gradle.properties`: `android.useAndroidX=true`, `org.gradle.jvmargs=-Xmx2g`, `android.nonTransitiveRClass=true`. Wrapper `gradle-8.14.9-bin.zip` com `distributionSha256Sum` (preencher na F1 com o valor oficial de gradle.org/release-checksums).

### 5.2 Manifest (contrato)

| Item | Valor |
|---|---|
| `<uses-permission>` | `INTERNET`, `ACCESS_NETWORK_STATE`, `ACCESS_WIFI_STATE`, `FOREGROUND_SERVICE`, `FOREGROUND_SERVICE_SPECIAL_USE`, `POST_NOTIFICATIONS`, `RECEIVE_BOOT_COMPLETED`, `WRITE_SECURE_SETTINGS` (com `tools:ignore="ProtectedPermissions"`), `REQUEST_IGNORE_BATTERY_OPTIMIZATIONS` |
| `<application>` | `allowBackup="false"`, `usesCleartextTraffic="false"`, `supportsRtl="true"`, `enableOnBackInvokedCallback="true"`, `theme="@style/Theme.ScrcpyWifi"` (Material3 DayNight NoActionBar), `label="@string/app_name"`, `icon="@mipmap/ic_launcher"` |
| `MainActivity` | `exported="true"`, intent-filter MAIN/LAUNCHER, `android:screenOrientation="unspecified"` |
| `service CompanionService` | `exported="false"`, `foregroundServiceType="specialUse"`, `<property android:name="android.app.PROPERTY_SPECIAL_USE_FGS_SUBTYPE" android:value="Mantém a depuração sem fio do Android disponível para sessões ADB locais"/>` |
| `receiver BootReceiver` | `exported="true"`, intent-filter `BOOT_COMPLETED` e `MY_PACKAGE_REPLACED` |
| `queries` | opcional: intent `android.settings.WIRELESS_DEBUGGING_SETTINGS` (não obrigatório — usar try/catch) |

Nota: `WRITE_SECURE_SETTINGS` não é concedida em runtime; é concedida uma vez via `adb shell pm grant com.douglas565.scrcpywifi android.permission.WRITE_SECURE_SETTINGS` (ver SPIKE). O app **deve** declarar a permissão no manifest para o grant funcionar.

### 5.3 Telas do APK e strings pt‑BR

`MainActivity` (única activity, `ScrollView`/`NestedScrollView` + `ConstraintLayout`), blocos na ordem:

1. **Hero** (cartão colorido por estado): título + corpo + ícone.
2. **Endereço para o PC** (cartão): `IP:porta` atual (mono, `textIsSelectable`), botão Copiar; quando há serviço de pareamento, inclui "Endereço de pareamento".
3. **Manter ligada** (cartão com Switch): `Religar após reiniciar`.
4. **Permissão necessária** (cartão, só quando não concedida): comando `adb shell pm grant …` em bloco mono + botão Copiar + explicação.
5. **Atalhos**: botões `Abrir depuração sem fio`, `Abrir opções do desenvolvedor`, `Desativar otimização de bateria`.
6. **Como funciona** (3 passos).
7. **Detalhes** (colapsável): última verificação, última falha.

Estados visuais do hero: `active` (verde), `off` (neutro), `no_permission` (âmbar), `no_wifi` (âmbar), `consent` (âmbar), `pairing` (azul). Regras de precedência: `no_permission` > `no_wifi` > `pairing` > `consent` > `off` > `active`.

Strings (`res/values/strings.xml`), chaves obrigatórias:

| Chave | Texto |
|---|---|
| `app_name` | `Scrcpy Wi-Fi` |
| `hero_active_title` | `Depuração sem fio ativa` |
| `hero_active_body` | `O celular está visível na rede. Abra o Scrcpy Wi-Fi no PC para espelhar.` |
| `hero_off_title` | `Depuração sem fio desligada` |
| `hero_off_body` | `Ative o interruptor abaixo para o app manter a depuração sem fio ligada.` |
| `hero_no_perm_title` | `Falta uma permissão` |
| `hero_no_perm_body` | `O app precisa de um comando único no PC para ligar a depuração sem fio sozinho.` |
| `hero_no_wifi_title` | `Sem Wi-Fi` |
| `hero_no_wifi_body` | `Conecte o celular a uma rede Wi-Fi para a depuração sem fio funcionar.` |
| `hero_consent_title` | `A rede precisa da sua permissão` |
| `hero_consent_body` | `Toque em “Abrir depuração sem fio” e permita nesta rede. Marque “Sempre permitir nesta rede”.` |
| `hero_pairing_title` | `Pareamento aberto` |
| `hero_pairing_body` | `No PC, escolha “Parear” e digite o código de 6 números que aparece no celular.` |
| `section_address` | `ENDEREÇO PARA O PC` |
| `address_label` | `IP e porta atuais` |
| `address_waiting` | `Aguardando o sistema…` |
| `address_hint` | `Use este endereço se o app do PC não encontrar o celular sozinho.` |
| `address_pairing_label` | `Endereço de pareamento` |
| `button_copy` | `Copiar` |
| `copied` | `Copiado` |
| `section_switch` | `MANTER LIGADA` |
| `switch_title` | `Religar após reiniciar` |
| `switch_desc` | `Quando o Wi-Fi voltar ou o celular reiniciar, o app tenta ligar a depuração sem fio de novo.` |
| `section_permission` | `PERMISSÃO NECESSÁRIA` |
| `permission_rationale` | `Copie o comando e rode uma vez no PC com o celular conectado por USB ou já pareado.` |
| `button_copy_command` | `Copiar comando` |
| `section_actions` | `ATALHOS` |
| `button_open_wireless` | `Abrir depuração sem fio` |
| `button_open_dev` | `Abrir opções do desenvolvedor` |
| `button_battery` | `Desativar otimização de bateria` |
| `section_howto` | `COMO FUNCIONA` |
| `howto_1` | `1. Rode o comando acima uma vez (só na primeira vez).` |
| `howto_2` | `2. Ligue o interruptor “Religar após reiniciar”.` |
| `howto_3` | `3. No PC, abra o Scrcpy Wi-Fi e toque em “Procurar celular”.` |
| `section_details` | `DETALHES` |
| `detail_last_check` | `Última verificação: %1$s` |
| `detail_last_error` | `Última falha: %1$s` |
| `button_try_again` | `Tentar de novo` |
| `button_stop` | `Desligar` |
| `status_channel_name` | `Status da depuração sem fio` |
| `status_channel_desc` | `Mostra se a depuração sem fio está ativa e o endereço para o PC` |
| `notif_title` | `Scrcpy Wi-Fi ativo` |
| `notif_active` | `Depuração sem fio ligada · %1$s` |
| `notif_waiting` | `Toque para permitir a depuração sem fio nesta rede` |
| `notif_off` | `Depuração sem fio desligada` |
| `notif_action_stop` | `Desligar` |
| `toast_permission_denied` | `Sem permissão para escrever o ajuste. Copie e rode o comando acima.` |
| `toast_write_failed` | `O sistema recusou a ativação automática. Abra a depuração sem fio e permita nesta rede.` |
| `battery_tip` | `Para o app não ser pausado, permita que ele funcione sem economia de bateria.` |

### 5.4 Regras de comportamento (`CompanionPolicy` — pura, testável)

```ts
enum Action { WRITE, WAIT, NOOP }
data class PolicyInput(
  val keepEnabled: Boolean, val permissionGranted: Boolean, val wifiConnected: Boolean,
  val settingValue: Int, val secondsSinceLastWrite: Long, val consentCooldownUntil: Long?, val nowEpochSec: Long
)
fun decide(input: PolicyInput): Action
```
Regras (nesta ordem):
1. `!keepEnabled || !permissionGranted || !wifiConnected` → `NOOP`.
2. `settingValue == 1` → `NOOP`.
3. `consentCooldownUntil != null && now < consentCooldownUntil` → `NOOP`.
4. `secondsSinceLastWrite < 60` → `WAIT`.
5. caso contrário → `WRITE`.

Fluxo do serviço após `WRITE`: grava `Settings.Global.putInt(cr, "adb_wifi_enabled", 1)` (nunca 0, nunca outra chave); espera 2,5 s (`Handler.postDelayed`); relê; se `== 1` → sucesso (limpa `consentCooldown`); se `== 0` → marca `consentCooldownUntil = now + 300 s`, notificação `notif_waiting`, registra `lastError = "consent_required"`.

Outras regras:
- `CompanionService` é **foreground service** (`START_STICKY`), notificação no canal `companion_status` (importância LOW, ongoing, `setOngoing(true)`), ação "Desligar" via `PendingIntent` para `CompanionService` (`ACTION_STOP`) que desliga o pref e para o serviço.
- Dispara avaliação em: `onCreate`/`onStartCommand`, `ConnectivityManager.NetworkCallback.onAvailable/onLost` (debounce 5 s), tick de 45 s via `Handler` (só com Wi-Fi ativo), ação do usuário "Tentar de novo".
- `NsdManager`: descobre `_adb-tls-connect._tcp` e `_adb-tls-pairing._tcp`; resolve e atualiza `WirelessDebugInfo` (`StateFlow`/callback para activity e serviço). Requer permissão `INTERNET`. Sempre `stopServiceDiscovery` ao parar; tratar `FAILURE_ALREADY_ACTIVE` reiniciando.
- `BootReceiver`: em `BOOT_COMPLETED` e `MY_PACKAGE_REPLACED`, se `prefs.keepEnabled` → `ContextCompat.startForegroundService(CompanionService)` (try/catch; se `ForegroundServiceStartNotAllowedException`, registra e posta notificação orientando abrir o app).
- `MainActivity`: pede `POST_NOTIFICATIONS` (API 33+) ao ligar o switch pela primeira vez; abre intents com fallback (`Intent("android.settings.WIRELESS_DEBUGGING_SETTINGS")` → `Settings.ACTION_APPLICATION_DEVELOPMENT_SETTINGS` → `Settings.ACTION_SETTINGS`) em try/catch; botão de bateria abre `Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS`.
- `AdbWifiController`: `isPermissionGranted()` via `checkSelfPermission`; `readWirelessEnabled()` via `Settings.Global.getInt(cr,"adb_wifi_enabled",0)`; `enableWireless()` conforme fluxo acima; nunca lança para fora (retorna `Result`).
- Sem root, sem acessibilidade, sem WRITE_SECURE_SETTINGS além de `adb_wifi_enabled`.

### 5.5 Testes unitários Android

| Teste | Casos |
|---|---|
| `CompanionPolicyTest` | sem permissão → NOOP; sem Wi‑Fi → NOOP; setting 1 → NOOP; cooldown ativo → NOOP; último write <60 s → WAIT; condições ok → WRITE; `keepEnabled=false` → NOOP |
| `AdbWifiControllerTest` | parsing de setting inválido (`-1`, ausente) → 0; comando de cópia exato; precedência de estado do hero (`no_permission` > `no_wifi` > `pairing` > `consent` > `off` > `active`) |

---

## 6. Workflow GitHub Actions (`.github/workflows/build.yml`)

Só artefatos. **Sem** `gh_token`, **sem** release, **sem** publish. `permissions: { contents: read }`. Triggers: `workflow_dispatch` e `push` (qualquer branch; no F5 o repo é publicado).

```yaml
name: build
on: [workflow_dispatch, push]
permissions: { contents: read }
concurrency: { group: build-${{ github.ref }}, cancel-in-progress: true }
jobs:
  android:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-java@v4
        with: { distribution: temurin, java-version: '17' }
      - uses: android-actions/setup-android@v3
      - run: sdkmanager "platform-tools" "platforms;android-36" "build-tools;36.0.0"
      - uses: gradle/actions/setup-gradle@v3
      - run: ./gradlew :app:testDebugUnitTest :app:assembleDebug --no-daemon
        working-directory: android
      - run: cp android/app/build/outputs/apk/debug/app-debug.apk scrcpy-wifi-companion-${{ github.sha }}-debug.apk
      - uses: actions/upload-artifact@v4
        with: { name: android-apk, path: scrcpy-wifi-companion-*-debug.apk }
  desktop:
    needs: android
    runs-on: windows-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with: { node-version: '22.24.0', cache: npm, cache-dependency-path: desktop/package-lock.json }
      - name: Baixar e verificar scrcpy 5.1
        working-directory: desktop
        run: |
          node scripts/fetch-scrcpy.mjs
          node scripts/verify-checksums.mjs
      - name: Instalar dependências
        working-directory: desktop
        run: npm ci
      - uses: actions/download-artifact@v4
        with: { name: android-apk, path: desktop/downloaded-apk }
      - name: Embutir APK
        working-directory: desktop
        run: |
          New-Item -ItemType Directory -Force resources | Out-Null
          Copy-Item (Get-ChildItem downloaded-apk -Filter *.apk | Select-Object -First 1).FullName resources/companion.apk
      - name: Testes unitários
        working-directory: desktop
        run: npm test
      - name: Empacotar Windows
        working-directory: desktop
        run: npx electron-builder --win nsis --x64
      - uses: actions/upload-artifact@v4
        with:
          name: desktop-windows
          path: |
            desktop/dist/*.exe
            desktop/dist/*.blockmap
```

Observações: `setup-android@v3` instala cmdline-tools e aceita licenças; se necessário adicionar `yes | sdkmanager --licenses` antes do passo do sdkmanager. Não usar cache de Gradle global sem chave; `setup-gradle` cuida. O job desktop também roda `node scripts/verify-checksums.mjs` antes do build (incluir passo).

---

## 7. Comandos de build reproduzíveis

**Android (local, LXC 100):**
```bash
export ANDROID_HOME="$HOME/Android/Sdk"
sdkmanager "platform-tools" "platforms;android-36" "build-tools;36.0.0"
cd android
./gradlew :app:testDebugUnitTest :app:assembleDebug --no-daemon
# saída: android/app/build/outputs/apk/debug/app-debug.apk
```

**Desktop (local, Linux com wine ou Windows):**
```bash
cd desktop
npm ci
npm run fetch:scrcpy      # baixa scrcpy-win64-v5.1.zip, valida SHA-256, extrai
npm test                  # node --test test/
npm run bundle:apk        # copia o APK para resources/companion.apk
npm run dist:win          # electron-builder NSIS x64
# saída: desktop/dist/ScrcpyWifiCompanion-Setup-0.1.0.exe
```
No LXC 100, `dist:win` usa wine (já instalado). O caminho canônico de release é o job `desktop` do CI (windows-latest).

**Smoke local do desktop sem empacotar:** `npm start` com `desktop/vendor/scrcpy-win64-v5.1` presente (ou `npm run dist:dir`).

---

## 8. Plano de testes unitários (desktop, `node --test`)

Fixtures reais (usar em `test/fixtures/`):

```
# mdns.txt
List of discovered mdns services
adb-14141FDF600081         _adb._tcp	          192.168.86.38:5555
adb-14141FDF600081-QXjCrW  _adb-tls-pairing._tcp  192.168.86.38:33861
adb-14141FDF600081-TnSdi9  _adb-tls-connect._tcp  192.168.86.38:33015

# devices.txt
List of devices attached
adb-14141FDF600081-TnSdi9._adb-tls-connect._tcp	device product:shiba model:Pixel_8 device:shiba transport_id:2
```

| Suíte | Casos obrigatórios |
|---|---|
| `mdnsParser` | 3 serviços com tipos corretos; tipo com ponto final (`_adb-tls-connect._tcp.`); tabs e múltiplos espaços; cabeçalho vazio → `[]`; linhas inválidas ignoradas (sem porta, porta `99999`, host vazio, porta não numérica, IPv6); duplicado mantém o último válido; `pickServices` prefere `lastHost`; nunca lança com entrada arbitrária |
| `devicesParser` | `device`, `offline`, `unauthorized`, `no permissions (...)`; linhas `* daemon not running…` ignoradas; `-l` com model/product/transport_id; `findTargetSerial` casa por nome mDNS (com e sem ponto), por `ip:porta`, e por único device; ambíguo → `null` |
| `backoff` | 1→1, 2→2, 3→4, 4→8, 5→16, 6→30, 7→30, 99→30, 0→1, −1→1 |
| `stateMachine` | caminho felizes: `DESCONECTADO→DESCOBERTO→PAREANDO→CONECTADO→TRANSMITINDO`; `LINK_LOST` → `RECONEXIONANDO`; `CONNECT_OK` com `resumeMirror` → `TRANSMITINDO`; 12 `RETRY_FAIL` → `ERRO` (`E_LINK_LOST`); `PAIR_FAIL code_invalid` 3× → `ERRO`; `PAIR_FAIL expired` → `ERRO`; `USER_RETRY` em erro não fatal volta; em erro fatal (`E_ANDROID_OLD`) não volta; `USER_STOP` de todos os estados → `DESCONECTADO`; evento inválido é ignorado; `pairFailures` zera ao sair de `PAREANDO` com sucesso |
| `sanitize` | código de pareamento em linha de `adb pair` → `••••••`; `ghp_…` e `github_pat_…` → `‹token›`; `Bearer abc.def` → `Bearer ‹token›`; ANSI removido; controle removido; linha de 5000 chars truncada em 2000 com sufixo; texto normal inalterado |
| `logger` | grava JSONL; rotação em 1 MB (3 arquivos); `recent()` retorna últimas N; `child('adb')` marca módulo; nunca contém o código original |
| `configStore` | defaults completos; merge parcial mantém o resto; chaves desconhecidas descartadas; tipos inválidos ignorados; JSON corrompido → backup `.corrupt-*` + defaults (`recovered:true`); escrita atômica (sem `.tmp` remanescente); config não contém `code`/`pin`/`token` |
| `scrcpyRunner` (`selectAudioArgs`/`buildScrcpyArgs`/`classifyScrcpyFailure`) | sdk 33 + auto → `--audio-source=playback`; sdk 31 + auto → `output`; sdk 29 → `--no-audio`; `keepAudioOnPhone` só com playback (sdk 33 → `--audio-dup`; sdk 31 → sem flag); `preference=playback` com sdk 31 → `output`; codec aac → `--audio-codec=aac`; ordem/args completos snapshot; `classify` opus/captura/none; `buildScrcpyArgs` inclui `-s serial`, `--window-title`, `--max-size` só se >0, `--video-bit-rate` |
| `errors`/`strings` | todo código do catálogo tem `title`/`detail` não vazios; todo estado tem `title`/`body`/`status`; interpolação `{chave}` cobre todas as chaves usadas |

Cobertura mínima: 100% dos parsers, backoff, stateMachine, sanitize; ≥90% em configStore/selectAudioArgs. Rodar `npm test` no CI e local.

---

## 9. Critérios de aceite (testáveis)

| # | Critério | Como verificar |
|---|---|---|
| AC1 | `npm test` e `./gradlew :app:testDebugUnitTest` passam sem falhas | CI/local, saída real |
| AC2 | Workflow `build` gera `android-apk` e `desktop-windows` em ubuntu/windows | execução do workflow (F4/F5) |
| AC3 | Exe instalado abre em 420×640 e 480×760 sem scroll horizontal, sem cortes, em tema claro e escuro | inspeção manual + screenshot; checklist 4.5 |
| AC4 | Todos os textos visíveis em pt‑BR; nenhum rótulo em inglês (exceto nomes próprios) | revisão de `strings.js`, `strings.xml`, HTML |
| AC5 | Com APK instalado + `pm grant` + interruptor ligado: após reboot com Wi‑Fi, `adb shell settings get global adb_wifi_enabled` = `1` em ≤60 s e `_adb-tls-connect._tcp` aparece no `adb mdns services` | teste manual no aparelho (F2/F4); sem aparelho, registrar bloqueio |
| AC6 | Fluxo de pareamento: código de 6 dígitos; inválido mostra erro inline sem sair da tela; expirado → `E_PAIR_EXPIRED` com ação `PAIR` | teste manual + unit stateMachine |
| AC7 | Conexão: exe descobre o celular em ≤10 s (mDNS) e `adb devices` mostra `device` em ≤15 s; sem digitar IP/porta | teste manual na rede do Groot |
| AC8 | Transmitindo: scrcpy abre com vídeo e áudio; sdk ≥33 usa `playback` (log/args), 30–32 usa `output`; falha de áudio cai para `output` e depois `--no-audio` com aviso | teste manual + unit args |
| AC9 | Queda de link: estado vai a `RECONEXIONANDO`, respeita backoff 1/2/4/8/16/30 s (visível no snapshot/log), volta a `TRANSMITINDO` quando a rede volta | teste manual (desligar Wi‑Fi do celular) + unit |
| AC10 | Logs nunca contêm código de pareamento/PAT (`sanitize` + inspeção de `companion.log` após pareamento) | unit + inspeção |
| AC11 | Config em `%APPDATA%\ScrcpyWifiCompanion\config.json` segue o schema, sem segredos; corromper o arquivo recupera defaults | unit + inspeção |
| AC12 | APK: permissões exatas do manifest; só escreve `adb_wifi_enabled`; FGS com notificação e ação Desligar; BootReceiver; `pm grant` documentado e copiável na UI | inspeção de manifest/`aapt dump badging` + teste manual |
| AC13 | CI não tem `publish`/`GH_TOKEN`; nenhum push sem F5 | revisão do workflow e do histórico git |
| AC14 | `npm run fetch:scrcpy` falha se o SHA‑256 do zip divergir do lock | teste com hash alterado em ambiente isolado |

---

## 10. Ordem de execução (coder) e handoff

| Fase | Conteúdo | Critério de saída |
|---|---|---|
| **F1** | Toolchain no LXC 100 (Android SDK cmdline-tools, `platforms;android-36`, `build-tools;36.0.0`, `platform-tools`, Gradle wrapper 8.14.9, Node/Electron conforme lock), esqueleto do repo, `fetch-scrcpy.mjs` + `verify-checksums.mjs`, workflow `build.yml`, scaffolds Android/Electron compilando, testes de parser/backoff/sanitize já verdes (TDD a partir das fixtures da seção 8) | `./gradlew :app:assembleDebug` e `npm test` verdes; `fetch:scrcpy` valida hash |
| **F2** | Executar `SPIKE-adb-wifi.md` e gravar `docs/spike/resultados.md`; implementar APK completo (manifest, serviço, receiver, NsdManager, UI 4 estados, testes unitários) | APK instalado em aparelho/emulador com `pm grant` ok; decisão go/no-go registrada |
| **F3** | Implementar desktop: `adb.js`, parsers, `stateMachine`, `backoff`, `connector`, `pairing`, `scrcpyRunner`, `configStore`, `logger`, `orchestrator`, IPC/preload seguro; UI 4 estados + tema claro/escuro + modal manual + configurações + registro, conforme wireframes/tokens; testes completos | `npm test` ≥90% e smoke `npm start` nas 4 telas (420×640 e wide) |
| **F4** | Integração ponta a ponta com celular real (pairing, conexão, áudio, reconexão, instalar companheiro), empacotamento `dist:win` com APK embutido, CI verde, README pt‑BR com passo a passo (links exatos, onde clicar), critérios AC1–AC14 | artefatos gerados e teste manual registrado |
| **F5** | **Só com PAT e confirmação explícita do Groot**: criar repo público `douglas565/scrcpy-wifi-companion`, push, primeira release com APK + instalador | autorização registrada |

Notas de handoff:
- Os 4 entregáveis da F0 estão em `~/crew/architect/scrcpy-wifi-companion/` e devem ser copiados para `docs/` no repo (`ADR → docs/adr/`, `SPEC`, `SPIKE`, `docs/ui/`). `toolchain.lock.json` vai para a raiz.
- Nunca commitar `vendor/`, `desktop/dist/`, `desktop/node_modules/`, builds Android, keystores ou logs.
- Em caso de divergência entre ADR e SPEC, **a SPEC vence** nos detalhes de contrato; a ADR vence nas decisões de arquitetura.

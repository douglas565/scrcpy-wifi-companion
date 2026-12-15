# ADR-0001 — Arquitetura do scrcpy-wifi-companion

| Campo | Valor |
|---|---|
| Status | **Aceita** (decisão do gate, não reabrir nesta fase) |
| Data | 2026-12-15 |
| Autor | architect (crew Groot) |
| Aprovação | Gate `20261215-1022-0b4783` — nível max, aprovado por timeout do card em 15/12/2026 |
| Fase | **F0** — ADR + especificação. Sem código de produção, sem instalação de toolchain, sem publicação |
| Repositório alvo | `github.com/douglas565/scrcpy-wifi-companion` (público) — **nada é publicado antes da F5** (push exige PAT e confirmação explícita do Groot) |
| Decisão | **Opção (A)**: scrcpy + adb empacotados (app Windows Electron) + APK companheiro Android |

---

## 1. Contexto

O Groot espelha o celular no PC com o scrcpy por cabo USB, com vídeo e áudio. O cabo está com defeito e desconecta sem parar. O scrcpy já suporta Wi‑Fi via ADB wireless (Android 11+), mas o uso manual é frágil:

- o **IP** do celular muda (DHCP);
- a **porta** de conexão é aleatória e muda a cada vez que a Depuração sem fio é ligada (inclusive após reboot);
- o **PIN de pareamento** (código de 6 dígitos) é efêmero — só existe enquanto a janela "Parear dispositivo com código de pareamento" está aberta;
- após **reboot** o Android desliga a "Depuração sem fio" (o toggle global `adb_wifi_enabled` volta a 0);
- a captura de **áudio** tem regras próprias por versão do Android (11/12/13+).

O objetivo é um kit com dois apps, ambos com UI bonita, responsiva, em pt‑BR, detalhada e convidativa:

1. **App Windows (.exe)** — descobre o celular na rede, pareia/conecta e inicia o scrcpy com vídeo+áudio em poucos cliques, sobrevivendo a mudança de IP/porta/PIN.
2. **APK companheiro (Android)** — mantém o ADB wireless vivo (religa a depuração sem fio após reboot/queda de Wi‑Fi) e mostra o status e o endereço atual para o PC.

### Estado do ambiente (verificado em 15/12/2026, LXC 100)

- Java 17 Temurin (`17.0.21.1`), git, Node `v22.24.0`, npm `10.9.9`, Python `3.13.5`, wine, internet OK, 104 GB livres em `/`.
- **Não existe ainda**: Android SDK, Gradle, adb, scrcpy, gh CLI, PAT do GitHub. A instalação da toolchain é a **F1 do coder**.
- Pesquisa desta ADR (fontes na seção 14): scrcpy `v5.1` (11/12/2026) com adb `37.0.4` embutido no zip `scrcpy-win64-v5.1.zip` (SHA‑256 `c605b06a…78d4`), Electron `45.7.0`, electron-builder `26.18.0`, AGP `8.13.2`, Gradle `8.14.9`, Kotlin `2.2.21`, Material Components `1.14.0`, SDK `platforms;android-36` / `build-tools;36.0.0`.

---

## 2. Forças e restrições

| Força | Implicação de projeto |
|---|---|
| Cabo USB defeituoso | O fluxo diário precisa ser 100% sem fio. O cabo só pode ser opcional (bootstrap alternativo). |
| IP/porta/PIN rotativos | Descoberta automática por **mDNS** (`adb mdns services`) e re-resolução a cada tentativa; nunca fixar porta. PIN nunca é persistido. |
| Reboot desliga a Depuração sem fio | APK companheiro com `WRITE_SECURE_SETTINGS` (concedido uma vez via `pm grant`) + Foreground Service + BootReceiver religam `adb_wifi_enabled`. |
| Áudio com regras por versão | `--audio-source=playback` (Android 13+) com fallback para `output` (Android 11/12), e fallback final sem áudio (só vídeo). |
| UI "bonita, responsiva, pt‑BR, detalhada e convidativa" | Design system próprio (claro/escuro), janela mínima 420×640 sem cortes, textos pt‑BR por estado, acessibilidade AA. |
| Segurança | IPC validado, sandbox, sem segredos persistidos, logs sanitizados, sem telemetria. |
| Publicação controlada | Nenhum push nesta fase. CI só gera artefatos; publicação é F5 com PAT + confirmação. |
| Custo/robustez de build | Electron sem framework de UI (HTML/CSS/JS puro, sem bundler); Android com Views + Material (sem Compose) para minimizar toolchain. |

---

## 3. Decisão

**Adotar a opção (A):**

- **Desktop**: app **Electron** (`Scrcpy Wi-Fi Companion`), sem dependências de runtime, com **scrcpy 5.1 + adb 37.0.4 empacotados** (extraídos do zip oficial `scrcpy-win64-v5.1.zip`, checksum verificado no build). O app fala ADB por CLI usando um **servidor ADB próprio e isolado** (porta 5038 + `ANDROID_USER_HOME` próprio), descobre o celular por mDNS, pareia com código de 6 dígitos, conecta e lança o `scrcpy.exe` com vídeo+áudio.
- **Android**: **APK companheiro** (`com.douglas565.scrcpywifi`, Kotlin + Views/Material 3, minSdk 30 / targetSdk 36) que: (i) liga `Settings.Global.ADB_WIFI_ENABLED = 1` via `WRITE_SECURE_SETTINGS`; (ii) roda um Foreground Service que reavalia a cada mudança de rede e a cada 45 s; (iii) religa no boot via BootReceiver; (iv) descobre e exibe `IP:porta` atuais via `NsdManager`; (v) mostra status, permissão, comando de concessão e atalhos para as telas do sistema.
- **Sem USB obrigatório**: o pareamento inicial por código já conecta o PC; com essa conexão o exe instala o APK (`adb install`), concede a permissão (`pm grant`) e valida. O cabo vira apenas um caminho alternativo.

O que **não** muda nesta fase: nada é publicado no GitHub; PAT não é solicitado; não há código de produção.

---

## 4. Alternativas consideradas (e critérios de reversão)

| Opção | Descrição | Prós | Contras | Critério de reversão (quando trocar para ela) |
|---|---|---|---|---|
| **A (escolhida)** | scrcpy+adb empacotados (Electron) + APK companheiro | Reusa scrcpy maduro (vídeo+áudio, baixa latência, hardware decode na 5.x); adb wireless com TLS; APK resolve reboot/OEM; tudo local, sem nuvem | Tamanho do Electron (~100 MB); 2 artefatos; depende de `WRITE_SECURE_SETTINGS` e mDNS | — |
| **B** | App Android próprio com `MediaProjection` + `AudioPlaybackCapture` + streaming (WebRTC/WebSocket) para um cliente no PC | Não depende de ADB/porta/PIN; controle total da UI | Vídeo/áudio com opt‑out de apps e DRM; precisa codec, sincronização, transporte, cliente pesado; manutenção grande; latência pior | Se, no spike F2, a religação automática do ADB wireless falhar de forma irrecuperável em ≥2 aparelhos/OEMs **e** o toggle manual diário for inaceitável para o Groot. |
| **C** | Script PowerShell + adb/scrcpy (sem Electron) | Zero dependência de Electron; build trivial | UI pobre; parsing/estado/backoff/log em script; sem APK; UX não atende "UI bonita" | Se o exe Electron ficar inviável de empacotar/rodar (2 iterações de build sem sucesso) e o Groot aceitar UX de terminal. |
| **D** | Soluções de mercado (QtScrcpy, scrcpy-gui, Vysor, AirDroid etc.) | Prontas | Não resolvem o problema central (religar wireless após reboot, PIN/porta rotativos, recovery no aparelho); privacidade/ads/licenças; sem controle do fluxo | Se o objetivo virar "zero desenvolvimento" e alguma solução resolver persistência do wireless no aparelho sem root. |
| **E** | `adb tcpip 5555` clássico + `adb connect ip:5555` | Simples; dispensa PIN; funciona em Android antigo; sem TLS handshake | **Exige USB após cada reboot** (cabo quebrado!); porta fixa e sem TLS (inseguro); não sobrevive a reboot sozinho | Como **plano B** embutido: se o aparelho do Groot tiver Android <11 ou o OEM bloquear a Depuração sem fio, o app pode oferecer "Modo clássico (precisa de USB uma vez)" como caminho alternativo. |

### Critérios de reversão da opção A (mensuráveis)

1. **Spike F2**: se em ≥2 aparelhos/OEMs testados a escrita de `adb_wifi_enabled` for recusada mesmo com `WRITE_SECURE_SETTINGS` concedido e o diálogo de consentimento não puder ser resolvido com "Sempre permitir nesta rede" → reabrir decisão (B ou E).
2. **Descoberta**: se em 5 tentativas consecutivas na rede do Groot o fluxo diário passar de 3 interações ou 60 s até o espelhamento (mesmo com o fallback manual) → revisar arquitetura de descoberta (fallback B/E).
3. **Áudio**: se após `playback` → `output` → `aac` o áudio continuar falhando no aparelho do Groot → aceitar vídeo‑apenas e reavaliar B se áudio for requisito duro.
4. **Build**: se o empacotamento Windows (electron‑builder) falhar em 2 iterações na F4 → migrar para C (PowerShell) ou Tauri.
5. **Android 15+ FGS/boot**: se o Foreground Service não subir após `BOOT_COMPLETED` e não houver alternativa sem root → orientar toggle manual + notificação e reavaliar E.

---

## 5. Arquitetura

### 5.1 Visão de componentes

```
┌───────────────────────────── PC Windows ─────────────────────────────────┐
│ Electron 45                                                               │
│                                                                           │
│  ┌────────────────────┐   IPC (contextBridge, canais validados)          │
│  │ Renderer           │◄──────────────────────────────┐                  │
│  │ HTML/CSS/JS puro   │                               │                  │
│  │ pt-BR · claro/escuro│                              │                  │
│  └────────────────────┘                               │                  │
│                                              ┌────────▼───────────────┐  │
│                                              │ Main (Node 22)         │  │
│                                              │  orchestrator          │  │
│                                              │   ├ stateMachine (pura)│  │
│                                              │   ├ discovery (mDNS)   │  │
│                                              │   ├ pairing/connector  │  │
│                                              │   ├ scrcpyRunner       │  │
│                                              │   ├ configStore        │  │
│                                              │   └ logger (sanitiza)  │  │
│                                              └───┬──────────────┬─────┘  │
│                                                  │ spawn        │ spawn  │
│                                     ┌────────────▼─────┐ ┌──────▼───────┐ │
│                                     │ adb.exe 37.0.4   │ │ scrcpy.exe   │ │
│                                     │ servidor :5038   │ │ 5.1 + server │ │
│                                     │ keys em userData │ │ (mesmo env)  │ │
│                                     └────────┬─────────┘ └──────┬───────┘ │
└──────────────────────────────────────────────┼──────────────────┼─────────┘
                                               │  LAN Wi‑Fi       │
                                   mDNS (5353 UDP) + ADB TLS (TCP, porta aleatória)
                                               │                  │
                         ┌─────────────────────▼──────────────────▼─────────┐
                         │ Celular Android 11+                              │
                         │  adbd · TLS server · pairing server (6 díg.)     │
                         │  App "Scrcpy Wi-Fi" (APK companheiro)            │
                         │   ├ CompanionService (FGS, status, 45 s tick)    │
                         │   ├ BootReceiver (BOOT_COMPLETED)                │
                         │   ├ NsdManager (_adb-tls-connect/pairing._tcp)   │
                         │   └ Settings.Global.adb_wifi_enabled = 1         │
                         └──────────────────────────────────────────────────┘
```

### 5.2 Fronteiras de processo e confiança

- **Renderer**: sem Node, sem acesso ao SO. `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`, CSP `default-src 'self'`. Só conversa com o main por canais listados na SPEC.
- **Main**: único que executa processos. Sempre `spawn` com array de argumentos, `shell: false`, `windowsHide: true`. Nunca interpola entrada do usuário em string de shell.
- **Preload**: expõe `window.companion` com métodos tipados; valida tipos no main (regex de código, host, porta).
- **ADB/scrcpy**: binários locais empacotados; nenhum download em runtime; verificação SHA‑256 no build e no primeiro uso (opcional).
- **Celular**: APK declara `WRITE_SECURE_SETTINGS` e **só escreve a chave `adb_wifi_enabled`**; nunca escreve 0; nunca lê contas/arquivos.

### 5.3 Fluxos principais

**Primeiro uso (sem cabo):**
1. No celular: Opções do desenvolvedor → Depuração sem fio → ligar (aceitar "Sempre permitir nesta rede") → "Parear dispositivo com código de pareamento".
2. No PC: abrir o app → `adb mdns services` mostra `_adb-tls-pairing._tcp` → app preenche `IP:porta` sozinho → usuário digita os 6 dígitos → `adb pair IP:PORTA CODIGO`.
3. App conecta (`adb connect` no `_adb-tls-connect._tcp`, ou o próprio adb auto‑conecta) → `adb devices` = `device`.
4. App inicia o scrcpy (vídeo+áudio).
5. App oferece "Instalar app companheiro": `adb install -r companion.apk` → `pm grant … WRITE_SECURE_SETTINGS` → instrui a ativar o interruptor no celular. A partir daí o celular se mantém visível sozinho após reboot.

**Uso diário:** abrir o exe → descoberta mDNS (≤10 s) → `adb connect` → scrcpy abre automaticamente (config `autoStartMirror: true`). Se já estiver conectado pelo auto‑connect do adb, o app só detecta e lança o scrcpy.

**Reconexão:** queda de Wi‑Fi/link → scrcpy sai ou `adb get-state` ≠ `device` → RECONEXIONANDO com backoff 1/2/4/8/16/30 s (máx. 12 tentativas) → nova varredura mDNS (porta pode ter mudado) → conecta → relança o scrcpy se estava transmitindo.

**Reboot do celular:** Android sobe → BootReceiver → CompanionService → `adb_wifi_enabled=1` (se Wi‑Fi conectado) → `_adb-tls-connect._tcp` é publicado → PC (se aberto) reencontra pelo mDNS; se não, na próxima abertura do exe.

### 5.4 Layout do repositório (contrato)

```
scrcpy-wifi-companion/
├── README.md
├── LICENSE                                (MIT)
├── .gitignore
├── .editorconfig
├── toolchain.lock.json                    (versões fixadas — na F1 também copiar para docs/)
├── docs/
│   ├── adr/ADR-0001-arquitetura.md
│   ├── SPEC-tecnica.md
│   ├── SPIKE-adb-wifi.md
│   └── ui/                                (design system + wireframes)
├── .github/workflows/build.yml            (ubuntu→APK, windows→exe; sem publish)
├── android/
│   ├── settings.gradle.kts · build.gradle.kts · gradle.properties
│   ├── gradle/libs.versions.toml
│   ├── gradlew · gradlew.bat · gradle/wrapper/{gradle-wrapper.jar,gradle-wrapper.properties}
│   └── app/
│       ├── build.gradle.kts · proguard-rules.pro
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
│           ├── main/res/…                 (layout, values, drawable, mipmap)
│           └── test/java/…                (testes unitários JUnit)
└── desktop/
    ├── package.json · package-lock.json · electron-builder.yml
    ├── scripts/{fetch-scrcpy.mjs,bundle-apk.mjs,verify-checksums.mjs}
    ├── src/main/{main.js,window.js,ipc.js,env.js}
    ├── src/preload/preload.js
    ├── src/core/{adb.js,mdnsParser.js,devicesParser.js,stateMachine.js,backoff.js,
    │             pairing.js,connector.js,scrcpyRunner.js,orchestrator.js,
    │             configStore.js,logger.js,sanitize.js,errors.js,strings.js}
    ├── src/renderer/{index.html,styles/{tokens,base,components,layout,states}.css,
    │                 js/{app,views,dom,format}.js,assets/*.svg}
    ├── resources/{icon.ico,companion.apk}   (companion.apk gerado no build)
    ├── vendor/scrcpy-win64-v5.1/            (gerado por fetch-scrcpy.mjs; gitignored)
    └── test/*.test.js                       (node:test)
```

### 5.5 Toolchain lock

Fonte única: `toolchain.lock.json` (entregue junto desta ADR; o coder copia para a raiz do repo). Resumo:

| Componente | Versão fixada | Observação |
|---|---|---|
| scrcpy (Windows x64) | **5.1** | `scrcpy-win64-v5.1.zip` — 11 573 911 bytes, SHA‑256 `c605b06a5875f54dcceecc499dcee0eca0e3102ecfacf738660c12dbcbdc78d4`; o zip já contém `scrcpy.exe`, `scrcpy-server` (SHA‑256 `7adb82c9…c1739`), `adb.exe` (37.0.4) e DLLs |
| adb | **37.0.4** (embutido no scrcpy 5.1) / platform‑tools **37.0.3** no build Android | `adb mdns services`, `adb pair host:port code`, `adb connect`, `adb mdns check` confirmados na 37.0.3 |
| Node.js (build/desktop) | **22.24.0** (engines `>=22.12.0`) | Electron 45.7.0 exige Node ≥22.12 |
| Electron | **45.7.0** | npm `electron@45.7.0` |
| electron-builder | **26.18.0** | target NSIS x64 |
| JDK | **17** (Temurin 17.0.21.1) | exigido pelo AGP |
| Gradle | **8.14.9** | wrapper com `distributionSha256Sum` |
| AGP | **8.13.2** | requer Gradle ≥8.13 |
| Kotlin | **2.2.21** | plugin `org.jetbrains.kotlin.android` |
| Android SDK | `platforms;android-36`, `build-tools;36.0.0`, `platform-tools;37.0.3` | compileSdk/targetSdk 36, minSdk 30 |
| AndroidX / Material | material **1.14.0**, constraintlayout **2.2.2**, core‑ktx **1.19.1**, appcompat **1.8.0**, activity‑ktx **1.13.0**, lifecycle‑service **2.11.1** | Views + Material 3, sem Compose |
| GitHub Actions | `checkout@v4`, `setup-java@v4`, `setup-node@v4`, `setup-android@v3`, `setup-gradle@v3`, `upload-artifact@v4` | só artefatos, sem `GH_TOKEN`/publish |

Atualização de versão: sempre em PR próprio, com novo SHA‑256 do zip do scrcpy e reexecução dos testes de parser (o formato de `adb mdns services` pode variar entre versões).

### 5.6 Isolamento do ADB (decisão de arquitetura)

- O app **não usa** o adb global do usuário. Define no ambiente de `adb.exe` **e** de `scrcpy.exe`:
  - `ANDROID_USER_HOME = <userData>/android` → chave ADB própria e estável (o pareamento fica vinculado a ela, sobrevive a updates do app).
  - `ANDROID_ADB_SERVER_PORT = 5038` (se ocupada, 5039/5040; persistida em `config.connection.adbPort`) → coexiste com Android Studio/adb do usuário sem `kill-server` global.
  - `ADB_MDNS=1` e `ADB_MDNS_OPENSCREEN=0` (força backend `libadbmdns`, o default da 37, documentado para troubleshooting).
- `scrcpy.exe` é lançado com `PATH` começando pela pasta `vendor/scrcpy` (onde estão `scrcpy.exe`, `scrcpy-server`, `adb.exe`), então usa exatamente o mesmo adb/servidor/chave.

---

## 6. Máquina de estados

### 6.1 Estados

| Estado | Significado | Pista visual (UI) |
|---|---|---|
| `DESCONECTADO` | Sem vínculo ADB e sem serviço mDNS visível (descoberta ativa ou pausada) | neutro |
| `DESCOBERTO` | `adb mdns services` lista serviço do celular (`_adb-tls-pairing._tcp` e/ou `_adb-tls-connect._tcp`), ainda sem conexão | info (azul) |
| `PAREANDO` | Pareamento iniciado pelo usuário: aguardando código / `adb pair` em execução / conectando após parear | atenção (âmbar) |
| `CONECTADO` | `adb devices` mostra o alvo como `device`; scrcpy ainda não iniciado | teal |
| `TRANSMITINDO` | `scrcpy.exe` vivo e vínculo `device` estável | sucesso (verde) |
| `RECONEXIONANDO` | Vínculo caiu ou scrcpy saiu sem ação do usuário; tentativas com backoff | atenção (âmbar, pulsante) |
| `ERRO` | Falha fatal ou tentativas esgotadas; espera ação do usuário | perigo (vermelho) |

> `DESCoberto` do briefing = `DESCOBERTO`. `DESCONECTADO` é o estado inicial/ocioso (necessário para a UI de boas‑vindas).

### 6.2 Transições

| De | Evento | Para | Ação / efeito |
|---|---|---|---|
| `DESCONECTADO` | `SERVICE_FOUND` (connect, já pareado) | `RECONEXIONANDO` (`phase=first-connect`, tentativa 1) | efeito `CONNECT_NOW` |
| `DESCONECTADO` | `SERVICE_FOUND` (só pairing) | `DESCOBERTO` | UI habilita "Parear" |
| `DESCOBERTO` | `USER_PAIR` | `PAREANDO` | efeito `OPEN_PAIR_FLOW` (pré-preenche endpoint do serviço pairing) |
| `DESCOBERTO` | `USER_CONNECT` | `RECONEXIONANDO` (`first-connect`) | efeito `CONNECT_NOW` |
| `DESCOBERTO` | `SCAN_EMPTY` (2 varreduras) | `DESCONECTADO` | — |
| `PAREANDO` | `PAIR_OK` | `PAREANDO` (fase `connecting`) | efeito `CONNECT_AFTER_PAIR` |
| `PAREANDO` | `CONNECT_OK` | `CONECTADO` | efeito `LOAD_DEVICE_INFO`; agenda `AUTO_START_MIRROR` |
| `PAREANDO` | `PAIR_FAIL` (código inválido) | `PAREANDO` | erro inline; contador de falhas +1 (3 → `ERRO`) |
| `PAREANDO` | `PAIR_FAIL` (expirado/serviço sumiu) | `ERRO` (`E_PAIR_EXPIRED`) | — |
| `PAREANDO` | `PAIR_CANCEL` | `DESCONECTADO` | efeito `CANCEL_PAIR` |
| `PAREANDO` | `TIMEOUT` (30 s) | `ERRO` (`E_TIMEOUT`) | — |
| `CONECTADO` | `AUTO_START_MIRROR` / `USER_START_MIRROR` | `TRANSMITINDO` | efeito `START_SCRCPY` |
| `CONECTADO` | `LINK_LOST` | `RECONEXIONANDO` | efeito `STOP_SCRCPY` (se houver) |
| `CONECTADO` | `USER_DISCONNECT` | `DESCONECTADO` | efeito `ADB_DISCONNECT` |
| `TRANSMITINDO` | `SCRCPY_EXIT` / `LINK_LOST` (auto‑reconnect ligado) | `RECONEXIONANDO` | efeito `STOP_SCRCPY`; guarda `resumeMirror=true` |
| `TRANSMITINDO` | `USER_STOP_MIRROR` | `CONECTADO` | efeito `STOP_SCRCPY` (sem reconectar) |
| `TRANSMITINDO` | `USER_DISCONNECT` | `DESCONECTADO` | efeito `STOP_SCRCPY` + `ADB_DISCONNECT` |
| `TRANSMITINDO` | `FATAL` (ex.: `E_SCRCPY_MISSING`) | `ERRO` | — |
| `RECONEXIONANDO` | `CONNECT_OK` (resumeMirror) | `TRANSMITINDO` | efeito `START_SCRCPY` |
| `RECONEXIONANDO` | `CONNECT_OK` (sem resume) | `CONECTADO` | (`AUTO_START_MIRROR` se configurado) |
| `RECONEXIONANDO` | `RETRY_FAIL` e tentativa < máx. | `RECONEXIONANDO` | efeito `SCHEDULE_RETRY` (backoff) |
| `RECONEXIONANDO` | `RETRY_FAIL` e tentativa = máx. (12) | `ERRO` (`E_LINK_LOST`) | — |
| `RECONEXIONANDO` | `USER_STOP` | `DESCONECTADO` | efeito `CANCEL_RETRY` |
| `RECONEXIONANDO` | `USER_RETRY` | `RECONEXIONANDO` | zera tentativa, efeito `CONNECT_NOW` |
| `RECONEXIONANDO` | `FATAL` (`E_ANDROID_OLD`) | `ERRO` | — |
| `ERRO` | `USER_RETRY` | `RECONEXIONANDO` (`first-connect`, tentativa 1) | se erro não fatal; erro fatal mantém `ERRO` |
| `ERRO` | `USER_MANUAL_ENDPOINT` | `RECONEXIONANDO` (`first-connect`) | efeito `CONNECT_MANUAL` |
| `ERRO` | `USER_CANCEL` | `DESCONECTADO` | — |
| qualquer | `USER_STOP` / shutdown | `DESCONECTADO` | cancela timers, mata scrcpy, para polling |

### 6.3 Timeouts e backoff

| Operação | Timeout | Ao estourar |
|---|---|---|
| `adb start-server` | 10 s | `E_ADB_START` |
| `adb mdns services` (uma varredura; poll 3 s) | 4 s | varredura ignorada; 3 falhas seguidas → `E_MDNS_DISABLED` |
| `adb mdns check` | 4 s | `E_MDNS_DISABLED` |
| `adb pair host:port code` | 30 s (total na tela de código) | `E_TIMEOUT` |
| `adb connect host:port` | 15 s | conta como tentativa falha → backoff |
| `adb devices -l` / `get-state` | 4 s | conta como link perdido |
| `adb shell` (props, `pm grant`, `settings`) | 6 s (10 s instalar; 120 s `install`) | erro específico da operação |
| Janela de subida do scrcpy | 8 s (ou linha `INFO: Device:`) | `E_SCRCPY_EXIT` → reconexão |
| Poll de vínculo em `CONECTADO` / `TRANSMITINDO` | 2 s / 3 s | — |

**Backoff (função pura `delaySeconds(attempt)`):** tentativas 1→**1 s**, 2→**2 s**, 3→**4 s**, 4→**8 s**, 5→**16 s**, 6+→**30 s** (teto). Sem jitter (rede local, determinístico para testes). `maxAttempts = 12` (configurável). Sucesso zera o contador. `USER_RETRY` zera o contador.

**Regra de histerese do mDNS:** um serviço só é considerado "sumido" após **2 varreduras consecutivas** sem ele (≥6 s); evita piscar estado em redes lentas.

---

## 7. Comandos ADB de referência

Todos executados com o ambiente isolado (seção 5.6), `shell:false`, array de argumentos.

| Objetivo | Comando exato | Saída esperada (exemplo) |
|---|---|---|
| Versão | `adb --version` | `Android Debug Bridge version 1.0.41` / `Version 37.0.4-…` |
| Subir servidor | `adb start-server` | (vazio; rc 0) |
| Diagnóstico | `adb server-status` | `mdns_enabled: true`, `mdns_backend: LIBADBMDNS`, `version: "37.0.4"` |
| mDNS ok? | `adb mdns check` | `mdns daemon version [adb discovery 0.0.0]` (rc 0) |
| Descobrir | `adb mdns services` | `List of discovered mdns services` + linhas `adb-… _adb-tls-connect._tcp 192.168.0.23:41023` |
| Parear | `adb pair 192.168.0.23:37215 123456` | `Successfully paired to 192.168.0.23:37215 [guid=adb-…]` (rc 0) |
| Conectar | `adb connect 192.168.0.23:41023` | `connected to 192.168.0.23:41023` (ou `already connected to …`) |
| Listar | `adb devices -l` | `List of devices attached` + `adb-…-TnSdi9._adb-tls-connect._tcp device product:… model:Pixel_8 …` |
| Estado | `adb -s <serial> get-state` | `device` (ou `offline` / erro) |
| Android SDK | `adb -s <serial> shell getprop ro.build.version.sdk` | `35` |
| Modelo | `adb -s <serial> shell getprop ro.product.model` | `Pixel 8` |
| Release | `adb -s <serial> shell getprop ro.build.version.release` | `15` |
| Toggle wireless | `adb -s <serial> shell settings get global adb_wifi_enabled` | `1` ou `0` |
| Toggle USB debug | `adb -s <serial> shell settings get global adb_enabled` | `1` ou `0` |
| Instalar APK | `adb -s <serial> install -r -d <caminho\companion.apk>` | `Success` |
| Conceder permissão | `adb -s <serial> shell pm grant com.douglas565.scrcpywifi android.permission.WRITE_SECURE_SETTINGS` | (vazio; rc 0) |
| Conferir permissão | `adb -s <serial> shell dumpsys package com.douglas565.scrcpywifi` (filtrar `WRITE_SECURE_SETTINGS`) | `android.permission.WRITE_SECURE_SETTINGS: granted=true` |
| Desconectar | `adb disconnect 192.168.0.23:41023` | `disconnected 192.168.0.23:41023` |

Notas de parsing (contrato na SPEC):
- `adb devices` pode listar o serial como **nome de instância mDNS** (`adb-<serial>-<sufixo>._adb-tls-connect._tcp`) quando a conexão é auto‑connect, ou como `ip:porta` após `adb connect`. O conector aceita ambos.
- Linhas de ruído (`* daemon not running; starting now at tcp:…`, `* daemon started successfully`) são ignoradas.
- Estados possíveis: `device`, `offline`, `unauthorized`, `no permissions`, `authorizing`.

### Seleção do serial alvo

1. Se há device `device` cujo serial casa com o nome do serviço `_adb-tls-connect._tcp` (igual, prefixo ou `ip:porta`) → é o alvo.
2. Senão, se há exatamente um device `device` → é o alvo (registra aviso se havia mais de um).
3. Se há vários e nenhum casa com o último `lastSerial`/`lastHost` → `E_DEVICE_BUSY` (UI pede escolha).
4. `unauthorized` → `E_UNAUTHORIZED` (orientar pareamento); `offline` → tratar como link perdido.

---

## 8. Áudio (decisão e fallback)

Requisitos: **scrcpy ≥ 2.0** (empacotamos 5.1) e **Android 11+** para encaminhar áudio; Android ≤10 → só vídeo (`--no-audio`, aviso na UI).

| Android | Fonte padrão do app | Flag | Observações |
|---|---|---|---|
| 13+ (SDK ≥33) | `playback` | `--audio-source=playback` | Apps podem optar por não capturar (fica silencioso nesses apps). Com `keepAudioOnPhone=true` adiciona `--audio-dup` (mantém som no celular). |
| 11–12 (SDK 30–32) | `output` (default do scrcpy) | `--audio-source=output` (ou omite) | Captura toda a saída via `REMOTE_SUBMIX` e **silencia** o alto‑falante do celular; no Android 11 a tela precisa estar desbloqueada ao iniciar. |
| ≤10 (SDK ≤29) | nenhum | `--no-audio` | UI avisa "Este Android não permite capturar áudio". |

- Preferência do usuário: `auto` (regra acima), `playback`, `output`, `none`. `auto` é o default.
- **Cadeia de fallback**: (1) fonte preferida; (2) se o stderr casar `Failed to initialize audio|Failed to capture audio|Could not capture audio` → tenta `--audio-source=output`; (3) se casar `Failed to initialize audio/opus` → troca codec para `--audio-codec=aac` antes do fallback de fonte; (4) se ainda falhar → relança com `--no-audio` e mostra banner "Seguindo só com vídeo". Nunca usar `--require-audio` (não queremos que o scrcpy morra por áudio).
- `--audio-dup` só é aceito com fonte `playback`; em SDK <33 é ignorado com aviso na UI.
- **DRM/FLAG_SECURE**: vídeo de apps protegidos fica preto (comportamento do Android, não é bug); áudio de apps com opt‑out some no modo `playback` — por isso `output` continua disponível nas configurações.
- Codecs: `opus` default; `aac` como fallback; `--audio-bit-rate=128K` default.

---

## 9. Segurança e privacidade

- **Desktop**: `contextIsolation:true`, `nodeIntegration:false`, `sandbox:true`, `webSecurity:true`; CSP `default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:`. Sem carregar conteúdo remoto; links externos só via `shell.openExternal` com allowlist (repo e docs do scrcpy). Navegação bloqueada (`will-navigate`).
- **IPC**: payloads validados no main; `action:pair` só aceita `code` `/^\d{6}$/`; endpoint `IPv4:porta` ou hostname RFC 1123 + porta 1–65535; nunca aceita comando/args arbitrários do renderer.
- **Segredos**: PIN/código nunca é salvo em config/log; PAT nunca é armazenado no app; nenhuma telemetria; config sem chaves privadas (ficam em `<userData>/android/adbkey`, fora do repo).
- **Logs**: sanitização obrigatória (código de pareamento → `••••••`; `ghp_…`/`github_pat_…`/`Bearer …` → `‹redacted›`; ANSI removido; linha ≤2000 chars). Rotação 1 MB × 3 arquivos em `<userData>/logs/`.
- **APK**: declara apenas as permissões necessárias; escreve **somente** `adb_wifi_enabled = 1`; sem `allowBackup`; sem tráfego externo; `usesCleartextTraffic=false`; componente de serviço `exported=false`; receiver só para `BOOT_COMPLETED`/`MY_PACKAGE_REPLACED`.
- **Supply chain**: scrcpy baixado só do release oficial com SHA‑256 verificado; dependências npm/Android fixadas em lockfile; GitHub Actions sem `GH_TOKEN` até F5.

---

## 10. Riscos e mitigações

| # | Risco | Prob. | Impacto | Mitigação |
|---|---|---|---|---|
| 1 | mDNS bloqueado (isolamento de clientes, VLAN, roteador só com IGMP proxy, Firewall do Windows) | Média | Alto | Fallback "Inserir IP e porta" com o `IP:porta` exibido pelo APK (NsdManager); diagnóstico `adb mdns check`; instrução para permitir `adb.exe` no Firewall (UDP 5353) na primeira execução; doc de roteador. |
| 2 | OEM/versão ignora ou reverte `adb_wifi_enabled`; diálogo de consentimento por rede | Média | Alto | Spike F2 com matriz Android 11–15 + OEM; APK relê o setting 2,5 s após escrever, detecta recusa e guia o usuário ("Sempre permitir nesta rede"); cooldown 5 min para não spammar; fallback toggle manual + tile nos ajustes rápidos; plano B = opção E. |
| 3 | `pm grant WRITE_SECURE_SETTINGS` indisponível em algum OEM | Baixa | Alto | Verificar no spike (`dumpsys package … granted=true`); se bloqueado, APK mostra o comando e instrui; alternativa: conceder via USB uma vez; se nenhum caminho → opção B/E. |
| 4 | FGS não sobe após boot (Android 15+ restringe tipos; economia de bateria) | Média | Médio | Tipo `specialUse` com subtipo declarado; pedir dispensa de otimização de bateria na UI; notificação persistente; spike verifica em Android 15; fallback: abrir o app no boot via notificação. |
| 5 | Áudio: Android 11 exige tela desbloqueada; apps com opt‑out; Opus ausente; DRM | Média | Médio | Regras da seção 8; fallback `output` → `aac` → `--no-audio`; banner explicativo; configuração manual de fonte. |
| 6 | SmartScreen/antivírus com .exe não assinado | Alta | Médio | Instrução "Mais informações → Executar assim mesmo" no README; assinatura de código fora do escopo v1; nomes/versões estáveis no instalador para regra de firewall. |
| 7 | Conflito com adb de outros apps (Android Studio) | Baixa | Médio | Servidor ADB próprio (`:5038`) + `ANDROID_USER_HOME` isolado; nada de `adb kill-server` global. |
| 8 | Porta/IP mudam após reboot/queda | Certa | Baixo | Nunca persistir porta como verdade; nova varredura mDNS a cada tentativa; `lastHost` só como dica. |
| 9 | Múltiplos celulares na rede | Baixa | Baixo | Casamento por nome de serviço/serial; se ambíguo, `E_DEVICE_BUSY` com seletor. |
| 10 | Código de pareamento vaza em log/argv | Baixa | Médio | Sanitização testada; código não persiste; argv só existe por milissegundos (aceito; alternativa via stdin documentada na SPEC). |
| 11 | Firewall do Windows pergunta na 1ª execução e usuário nega | Alta | Médio | Onboarding explica; botão "Abrir configurações do Firewall do Windows"; app detecta ausência de serviços e sugere. |
| 12 | Atualização do scrcpy muda formato de saída/CLI | Baixa | Médio | Versão fixada + SHA; testes de parser com fixtures; atualização só em PR dedicado. |
| 13 | Publicação acidental no GitHub | Baixa | Alto | Workflow sem `publish`/`GH_TOKEN`; F5 só com PAT e autorização explícita do Groot. |

---

## 11. Consequências

- **Positivas**: fluxo diário sem cabo, sem digitar IP/porta; recuperação automática de reboot; UI própria em pt‑BR; áudio com regras corretas por versão; isolamento de ADB evita conflitos; build reproduzível com checksums.
- **Negativas/aceitas**: peso do Electron (~100 MB instalado); dois artefatos e duas toolchains; exe sem assinatura (SmartScreen); dependência de `WRITE_SECURE_SETTINGS` e de mDNS; Android ≤10 fica sem áudio (e sem depuração sem fio → apenas opção E com USB).
- **Operacionais**: versões travadas em `toolchain.lock.json`; toda mudança de scrcpy/adb exige revisão dos parsers e do roteiro de spike.

---

## 12. Critérios de reversão (resumo)

1. Spike F2: bloqueio de `adb_wifi_enabled` em ≥2 aparelhos/OEMs sem contorno → reabrir A (B ou E).
2. Fluxo diário >3 interações ou >60 s em 5 tentativas consecutivas na rede do Groot → rever descoberta/arquitetura.
3. Áudio falhando em `playback`, `output` e `aac` no aparelho do Groot → aceitar vídeo‑apenas ou migrar para B se áudio for obrigatório.
4. Empacotamento Windows falhando 2× na F4 → C (PowerShell) ou Tauri.
5. FGS pós‑boot inviável no Android 15+ sem root → toggle manual + notificação; reavaliar E.

---

## 13. Fora de escopo (F0) e questões abertas

- **Fora de escopo v1**: gravação de tela, clipboard sync configurável, múltiplas janelas, modo câmera, OTG, auto‑update, assinatura de código, Play Store, iOS.
- **F5**: publicar repo público `douglas565/scrcpy-wifi-companion`, releases com APK + instalador — exige PAT e confirmação explícita do Groot. Nada disso ocorre nesta fase.
- **Aberto**: aparelho exato do Groot (marca/Android) para calibrar o spike F2; assinatura do exe (futuro); tradução para outros idiomas (não prevista; pt‑BR primeiro).

---

## 14. Referências

- scrcpy — releases (v5.1, 11/12/2026): https://github.com/Genymobile/scrcpy/releases
- scrcpy — documento de áudio (Android 11+, `playback`/`audio-dup` Android 13+): https://github.com/Genymobile/scrcpy/blob/master/doc/audio.md
- Android — ADB wireless (pairing, mDNS, `adb server-status`): https://developer.android.com/tools/adb
- Android — Platform Tools releases (37.0.4): https://developer.android.com/tools/releases/platform-tools
- AOSP — arquitetura do ADB Wi‑Fi (`_adb-tls-pairing/connect._tcp`, nomes de instância, auto‑connect): https://android.googlesource.com/platform/packages/modules/adb/+/refs/heads/main/docs/dev/adb_wifi.md
- AGP 8.13 (compatibilidade Gradle): https://developer.android.com/build/releases/gradle-plugin
- Gradle releases: https://gradle.org/releases/
- Electron releases: https://releases.electronjs.org/
- Verificação local (LXC 100, 15/12/2026): `adb` 37.0.3 (`mdns services`, `mdns check`, `pair --help`, `server-status`), conteúdo do `scrcpy-win64-v5.1.zip` e SHA‑256 em `SHA256SUMS.txt`.

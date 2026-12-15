# SPIKE — ADB wireless auto-religável (`adb_wifi_enabled` + `WRITE_SECURE_SETTINGS`)

> Roteiro de verificação da F2. Objetivo: provar (ou refutar) que o APK companheiro consegue manter a Depuração sem fio ligada sozinho, sem root, em Android 11–15 (e bônus 16/17), e que o fluxo PC (mDNS → parear → conectar → scrcpy) funciona ponta a ponta. Registrar tudo em `docs/spike/resultados.md` com a tabela da seção 6.

---

## 1. Hipóteses a testar

| # | Hipótese | Como falsificar |
|---|---|---|
| H1 | `adb shell pm grant <pkg> android.permission.WRITE_SECURE_SETTINGS` concede a permissão sem root em Android 11–15 | `dumpsys package` não mostra `granted=true` ou `pm grant` retorna erro |
| H2 | Com a permissão, `Settings.Global.putInt(cr,"adb_wifi_enabled",1)` liga a Depuração sem fio (setting lido = 1 e porta TLS/`_adb-tls-connect._tcp` passa a existir) | setting volta a 0 após 2,5 s/30 s, ou `getprop persist.adb.tls_server.enable` continua 0, ou serviço não é anunciado |
| H3 | O sistema exige consentimento por rede na primeira vez ("Sempre permitir nesta rede"); depois disso a escrita funciona calada nas próximas vezes/rede | diálogo reaparece sempre, ou escrita é sempre revertida |
| H4 | Após `BOOT_COMPLETED`, o Foreground Service (`specialUse`) sobe e reaplica o setting em ≤60 s com Wi‑Fi conectado | `dumpsys activity services` não mostra o serviço; setting fica 0 |
| H5 | Após reboot, a porta de conexão muda, mas `_adb-tls-connect._tcp` é reanunciado e o PC reconecta sem novo pareamento | `adb mdns services` no PC não mostra o serviço em ≤60 s |
| H6 | No PC, `adb mdns services` → `adb pair host:porta código` → `adb connect` funciona com a chave ADB isolada (`ANDROID_USER_HOME` próprio) | pareamento falha / serviço não descoberto |

---

## 2. Pré-requisitos

- PC com `adb` 37.0.x (o `adb.exe` do `scrcpy-win64-v5.1.zip` serve) e o repo com o workflow/scripts da F1.
- APK da F2 (`android/app/build/outputs/apk/debug/app-debug.apk`), instalável por `adb install -r`.
- Aparelho real do Groot (o mais importante) **e**, se possível, um segundo aparelho de outro OEM (Samsung/Xiaomi/Motorola) e/ou emulador Android 11–15.
- Wi‑Fi **sem isolamento de clientes** (PC e celular na mesma sub-rede). Anotar modelo do roteador e se há VLAN/guest.
- Para o PC: mesmo `ANDROID_USER_HOME` em todos os comandos do roteiro (definir uma variável) para não misturar chaves com o adb global.

```bash
# Sessão de teste (bash). No Windows/PowerShell, trocar por $env:ANDROID_USER_HOME=...
export ANDROID_USER_HOME="$HOME/.swc-spike-android"
export ANDROID_ADB_SERVER_PORT=5038
export ADB_MDNS=1 ADB_MDNS_OPENSCREEN=0
ADB=/caminho/para/adb          # ex.: desktop/vendor/scrcpy-win64-v5.1/adb.exe
PKG=com.douglas565.scrcpywifi
```

---

## 3. Matriz de teste (mínimo)

| Imagem | API | Onde | Obrigatório |
|---|---|---|---|
| Android 11 | 30 | Aparelho real ou emulador Google APIs | Sim |
| Android 12 / 12L | 31/32 | Emulador ou real | Sim (uma das duas) |
| Android 13 | 33 | Real/emulador | Sim |
| Android 14 | 34 | Real/emulador | Sim |
| Android 15 | 35 | Real (foco em FGS/boot) | Sim |
| Android 16/17 | 36/37 | Bônus (se houver aparelho) | Opcional |
| OEM do Groot | — | Aparelho do Groot | **Sim, bloqueante** |
| 2º OEM (se houver) | — | Samsung/Xiaomi/etc. | Recomendado |

Registrar **uma linha da tabela da seção 6 por (imagem × passo)** ou um bloco por aparelho. Sem aparelho real disponível, registrar explicitamente "não executado — bloqueio" (não inventar resultados).

---

## 4. Procedimento base (por aparelho/imagem)

### 4.1 Baseline (antes de instalar o app)

```bash
$ADB start-server
$ADB server-status | grep -E 'version|mdns'
$ADB mdns check
$ADB devices -l
$ADB -s <serial> shell getprop ro.build.version.sdk
$ADB -s <serial> shell getprop ro.build.version.release
$ADB -s <serial> shell getprop ro.product.manufacturer
$ADB -s <serial> shell getprop ro.product.model
$ADB -s <serial> shell settings get global adb_enabled
$ADB -s <serial> shell settings get global adb_wifi_enabled     # esperado: 0
$ADB -s <serial> shell getprop persist.adb.tls_server.enable   # esperado: 0/vazio
$ADB -s <serial> shell getprop service.adb.tls.port            # esperado: vazio
$ADB mdns services                                            # anotar se aparece algo
```

> Usar conexão USB para os comandos `-s <serial>` nesta fase (para o teste inicial do setting). Se o cabo do Groot estiver instável, usar um cabo bom temporário só no spike; o objetivo é justamente não precisar dele depois.

### 4.2 Concessão da permissão (H1)

```bash
$ADB -s <serial> install -r android/app/build/outputs/apk/debug/app-debug.apk
$ADB -s <serial> shell dumpsys package $PKG | grep -i WRITE_SECURE_SETTINGS   # antes: não concedida
$ADB -s <serial> shell pm grant $PKG android.permission.WRITE_SECURE_SETTINGS
$ADB -s <serial> shell dumpsys package $PKG | grep -i WRITE_SECURE_SETTINGS   # esperado: granted=true
```

Registrar: saída exata do `pm grant` (rc e stdout/stderr via `$ADB ...; echo rc=$?`), linha do `dumpsys`, e se a permissão continua `granted=true` após reboot (`adb reboot`, aguardar, reconectar USB, repetir `dumpsys`).

### 4.3 Escrita do setting via shell (prova de conceito do sistema, H2)

```bash
$ADB -s <serial> shell settings get global adb_wifi_enabled                  # 0
$ADB -s <serial> shell settings put global adb_wifi_enabled 1
$ADB -s <serial> shell settings get global adb_wifi_enabled                  # imediato: 1?
sleep 3
$ADB -s <serial> shell settings get global adb_wifi_enabled                  # 3s: ainda 1?
$ADB -s <serial> shell getprop persist.adb.tls_server.enable                 # esperado: 1
$ADB -s <serial> shell getprop service.adb.tls.port                          # esperado: porta 37xxx/4xxxx
$ADB mdns services                                                           # no PC: _adb-tls-connect._tcp aparece? anotar tempo
```

- Se o aparelho pedir "Permitir depuração sem fio nesta rede?" → marcar **"Sempre permitir nesta rede"** e tocar **Permitir**. Registrar que o diálogo apareceu (e em qual passo: shell ou app).
- Se o setting voltar a 0 em 3 s: anotar (provável falta de Wi‑Fi, consentimento negado ou OEM).
- Testar também com a **tela apagada** (botão power) e após **30 s**; e com o **modo avião** ligado/desligado.
- Repetir com o app (seção 4.4) — o teste de shell valida o sistema; o do app valida `WRITE_SECURE_SETTINGS`.

### 4.4 Escrita pelo app (H2/H3)

1. Abrir o app (`$ADB -s <serial> shell monkey -p $PKG -c android.intent.category.LAUNCHER 1` ou pelo ícone).
2. Verificar o cartão de permissão (deve sumir após o grant) e ligar o switch **"Religar após reiniciar"**.
3. Com `adb_wifi_enabled=0` (forçar: `$ADB -s <serial> shell settings put global adb_wifi_enabled 0` com a tela do app aberta — ou reiniciar o celular), observar o app reaplicar em ≤60 s:
   ```bash
   for i in 1 2 3 4 5 6; do $ADB -s <serial> shell settings get global adb_wifi_enabled; sleep 10; done
   ```
4. Coletar evidências:
   ```bash
   $ADB -s <serial> shell dumpsys activity services $PKG | grep -E 'CompanionService|isForeground|foregroundId'
   $ADB -s <serial> logcat -d -v time | grep -iE 'AdbDebugging|adb_wifi|scrcpywifi|CompanionService' | tail -80
   ```
5. Registrar se o sistema mostrou o diálogo de consentimento, se o app mostrou `hero_consent` ("A rede precisa da sua permissão") e se a notificação `notif_waiting` apareceu.

### 4.5 Reboot e boot automático (H4)

```bash
$ADB -s <serial> reboot
# aguardar o boot (adb wait-for-device; aguardar boot_completed=1)
$ADB -s <serial> shell getprop sys.boot_completed
$ADB -s <serial> shell settings get global adb_wifi_enabled     # t0
sleep 30; $ADB -s <serial> shell settings get global adb_wifi_enabled
sleep 30; $ADB -s <serial> shell settings get global adb_wifi_enabled
$ADB -s <serial> shell dumpsys activity services $PKG | grep -E 'CompanionService|isForeground'
$ADB -s <serial> shell getprop service.adb.tls.port
```

- **Cenário A**: Wi‑Fi já conecta no boot (rede salva). Esperado: setting = 1 e serviço ativo em ≤60 s após o boot.
- **Cenário B**: Wi‑Fi desligado no boot → ligar Wi‑Fi depois de 1 min → esperar até 60 s (NetworkCallback + tick 45 s) → setting deve ir a 1.
- **Cenário C**: trocar de rede Wi‑Fi (outra SSID não confiável) → o sistema pode pedir consentimento de novo; registrar comportamento (esperado: `hero_consent` + notificação; usuário permite; depois passa a funcionar nessa rede).
- No Android 15, anotar se o serviço subiu direto no boot ou se foi bloqueado (ver `logcat | grep -i ForegroundServiceStartNotAllowed`).

### 4.6 Descoberta mDNS e portas no PC (H5/H6)

```bash
# No PC, com o celular na mesma rede e depuração sem fio ligada:
$ADB mdns services
# anotar linhas _adb-tls-connect._tcp e _adb-tls-pairing._tcp (nome, ip:porta, hora)
```

- Anotar a porta de conexão antes e depois de cada reboot/liga-desliga (esperado: **muda**).
- **Pareamento** (uma vez):
  1. No celular: Opções do desenvolvedor → Depuração sem fio → "Parear dispositivo com código de pareamento". Anotar `IP:porta de pareamento` e o código de 6 dígitos (não salvar o código em lugar nenhum além do registro do spike como `••••••`).
  2. No PC: confirmar que `adb mdns services` mostra `_adb-tls-pairing._tcp` naquele IP:porta.
  3. `$ADB pair <ip>:<porta> <codigo>` → esperado `Successfully paired to … [guid=…]`, `rc=0`.
  4. `$ADB connect <ip>:<porta_connect>` (ou aguardar o auto‑connect) → `$ADB devices -l` → `device`.
- **Reconexão**: desligar/ligar Wi‑Fi do celular e reiniciar o aparelho; medir tempo até `_adb-tls-connect._tcp` reaparecer no PC e o `adb connect` funcionar **sem novo pareamento**.
- **Isolamento de chave**: confirmar que o pareamento sobrevive a `$ADB kill-server` + `$ADB start-server` (mesmo `ANDROID_USER_HOME`) e que um adb server com outro `ANDROID_USER_HOME` **não** conecta (prova de que a chave é a identidade).

### 4.7 Restrições de OEM/versão a observar

- `WRITE_SECURE_SETTINGS` negado ou revertido; `Settings.Global` somente leitura para apps de terceiros.
- Toggle `adb_wifi_enabled` aceito mas `persist.adb.tls_server.enable` não muda (setting "morto").
- Diálogo de consentimento sem opção "Sempre permitir nesta rede".
- Depuração sem fio desligando sozinha com tela apagada/economia de bateria (testar 30 min idle; opcional: `adb shell dumpsys deviceidle force-idle`).
- Restrição de FGS no boot (Android 15+), exceção `ForegroundServiceStartNotAllowedException`.
- Samsung: "Auto Blocker"/Knox pode bloquear ADB (registrar e documentar contorno manual).
- Xiaomi/HyperOS: opções extras de "Depuração USB (configurações de segurança)" e confirmações por rede.
- Android 17 / adb 37: comportamento de auto‑connect Wi‑Fi 2.0 (se disponível, só registrar; não bloqueia v1).

---

## 5. Como testar em emulador (quando não há aparelho)

Pré-requisito: Android SDK com `emulator`, `platform-tools`, `system-images;android-<NN>;google_apis;x86_64` (imagens **Google APIs**, userdebug, permitem `adb root`; imagens Google Play não). Em LXC 100 só funciona com KVM acessível; caso contrário, rodar na máquina do Groot (Windows/Android Studio) e copiar os resultados para `docs/spike/resultados.md`.

```bash
sdkmanager "system-images;android-30;google_apis;x86_64" "emulator"
avdmanager create avd -n swc-api30 -k "system-images;android-30;google_apis;x86_64" -d pixel_6
emulator -avd swc-api30 -no-snapshot -no-boot-anim &
adb wait-for-device
adb shell getprop sys.boot_completed   # 1
```

O que o emulador valida bem:
- H1 (`pm grant` + `dumpsys`), H2/H3 (setting e consentimento), H4 (FGS após `adb reboot`), UI do app, notificações, NsdManager local.
- Passos: `adb install -r app-debug.apk`; `adb shell pm grant …`; ligar o switch na UI; `adb reboot`; medir setting/serviço; `adb shell dumpsys activity services com.douglas565.scrcpywifi`.
- Inspeção de UI sem mouse: `adb shell uiautomator dump /sdcard/ui.xml && adb shell cat /sdcard/ui.xml | grep -oE 'text="[^"]*"' | head -40` (útil para ler o código de pareamento na tela e confirmar strings pt‑BR).

O que o emulador **não** valida (limitações):
- **mDNS do guest não chega ao host**: a rede do emulador é NAT (`10.0.2.x`); `adb mdns services` no PC não vê o emulador. H5/H6 (descoberta real) exigem aparelho físico na mesma LAN.
- **Pareamento via rede**: o guest não é roteável. Alternativa experimental: `adb root`, achar a porta de pareamento com `adb shell "ss -tlnp | grep adbd"` (e a de conexão com `getprop service.adb.tls.port`), redirecionar com `adb emu redir add tcp:<portaHost>:<portaGuest>` e testar `adb pair 127.0.0.1:<portaHost> <codigo>` / `adb connect 127.0.0.1:<portaHost>`. Pode falhar se o TLS exigir o hostname/IP do guest; se falhar, registrar e considerar o teste de pareamento **não concluído** no emulador.
- Desempenho/áudio do scrcpy no emulador não representa o aparelho real.

---

## 6. O que registrar (template em `docs/spike/resultados.md`)

Cabeçalho por execução:

```
Data/hora:
Executor:
PC: (SO, versão do adb, ANDROID_USER_HOME, porta do servidor)
Rede: (roteador, SSID, VLAN/guest?, isolamento de clientes?)
Aparelho/imagem: (fabricante, modelo, Android, API, build, imagem do emulador)
APK: (versão, sha256)
```

Tabela de resultados (uma linha por verificação):

| Campo | Exemplo |
|---|---|
| ID / hipótese | H1 / H2 / H3 / H4 / H5 / H6 |
| Passo | "4.2 pm grant" |
| Comando | `adb shell pm grant …` |
| Resultado observado | `rc=0`; `dumpsys`: `WRITE_SECURE_SETTINGS: granted=true` |
| Evidência | trecho literal da saída (sanitizado; sem código de pareamento) |
| Tempo | `t+2,5 s: setting=1`; `t+30 s: 1` |
| Veredito | OK / FALHOU / NÃO EXECUTADO |
| Observações | diálogo apareceu? "Sempre permitir" disponível? |

Campos específicos a preencher por aparelho:

- `adb_wifi_enabled`: antes / após 2,5 s / após 30 s / após reboot t0, t30, t60.
- `getprop persist.adb.tls_server.enable`: antes / depois.
- `getprop service.adb.tls.port`: antes / depois / após reboot.
- `dumpsys package $PKG | grep WRITE_SECURE_SETTINGS`: antes / depois do grant / após reboot.
- `adb mdns services` no PC: linhas com horário; tempo até aparecer após reboot.
- Pareamento: `adb pair` rc e mensagem; `adb devices` estado; reconexão sem novo pareamento (S/N).
- FGS: `isForeground`, presença no boot, exceções no logcat.
- Bateria: `adb shell dumpsys deviceidle whitelist | grep scrcpywifi` (se o usuário desativou a otimização).
- UI: strings pt‑BR conferidas, estados do hero observados, notificação exibida.

---

## 7. Critérios go/no-go (para a ADR)

- **GO**: em **todas** as imagens obrigatórias (11–15) e no aparelho do Groot: H1 OK; H2 OK (setting fica 1 após 30 s e `_adb-tls-connect._tcp` aparece); H3 resolvido com "Sempre permitir nesta rede" (mesmo que exiba o diálogo na primeira vez); H4 OK no Android 15; H5/H6 OK no aparelho do Groot.
- **GO com ressalvas**: uma imagem falha em H2/H4 mas o aparelho do Groot passa e existe contorno documentado (toggle manual + notificação, tile, ou `adb tcpip` clássico). Registrar o contorno na UI/README e seguir.
- **NO-GO (reabrir ADR §4/§12)**: o aparelho do Groot falha em H1/H2 sem contorno, **ou** 2+ OEMs falham em H1/H2 → avaliar opção B (MediaProjection) ou E (adb tcpip clássico). Se H5/H6 falham só por mDNS no roteador do Groot, o fallback manual (IP:porta exibido pelo APK) mantém o A viável — medir o custo de interação.

---

## 8. Plano B se o OEM bloquear

| Nível | Situação | Contorno | Efeito na arquitetura |
|---|---|---|---|
| B1 | `pm grant` funciona, mas escrita em background é revertida sem diálogo | App abre a tela de Depuração sem fio (intent) + notificação/banner orientando; usuário liga manualmente 1× por boot | Mantém A; UI ganha estado "precisa de você"; AC5 vira "manual assistido" |
| B2 | Escrita funciona só com o app em primeiro plano | Botão "Ligar agora" em primeiro plano + tile nos ajustes rápidos (`TileService`) | Adicionar `TileService` ao APK (fora do v1; só se spike exigir) |
| B3 | Diálogo de consentimento aparece sempre | Fluxo guiado: app abre a tela, usuário marca "Sempre permitir nesta rede"; cooldown de 5 min evita spam | Já previsto (`hero_consent`/`notif_waiting`) |
| B4 | Depuração sem fio do Android 11+ indisponível (Android ≤10 ou OEM removeu a tela) | Opção E: `adb tcpip 5555` com USB uma vez; `adb connect ip:5555`; repetir após cada reboot | Novo modo "Clássico (USB necessário)" no desktop; APK mostra o IP |
| B5 | Nada disso funciona de forma aceitável | Reabrir decisão: opção B (app próprio com MediaProjection + AudioPlaybackCapture) | Nova ADR; APK atual vira legado |

Critério para acionar cada nível: ver seção 7 e ADR §12. Toda decisão de contorno deve ser registrada em `docs/spike/resultados.md` e refletida na SPEC antes da F3.

---

## 9. Comandos úteis (cola rápida)

```bash
# Ambiente isolado
export ANDROID_USER_HOME="$HOME/.swc-spike-android" ANDROID_ADB_SERVER_PORT=5038 ADB_MDNS=1 ADB_MDNS_OPENSCREEN=0
ADB=./adb; PKG=com.douglas565.scrcpywifi; S=<serial>

$ADB start-server && $ADB server-status | grep -E 'version|mdns'
$ADB mdns check
$ADB mdns services
$ADB -s $S shell getprop ro.build.version.sdk
$ADB -s $S shell settings get global adb_wifi_enabled
$ADB -s $S shell settings get global adb_enabled
$ADB -s $S shell getprop persist.adb.tls_server.enable
$ADB -s $S shell getprop service.adb.tls.port

$ADB -s $S install -r app-debug.apk
$ADB -s $S shell pm grant $PKG android.permission.WRITE_SECURE_SETTINGS
$ADB -s $S shell dumpsys package $PKG | grep -i WRITE_SECURE_SETTINGS
$ADB -s $S shell settings put global adb_wifi_enabled 1
$ADB -s $S shell settings get global adb_wifi_enabled

$ADB pair <ip>:<porta> <codigo>
$ADB connect <ip>:<porta>
$ADB devices -l
$ADB -s $S shell dumpsys activity services $PKG | grep -E 'CompanionService|isForeground'
$ADB -s $S logcat -d -v time | grep -iE 'AdbDebugging|adb_wifi|CompanionService' | tail -80
$ADB -s $S shell dumpsys deviceidle whitelist | grep scrcpywifi
```

Limpeza ao final do spike (por aparelho):
```bash
$ADB -s $S shell pm revoke $PKG android.permission.WRITE_SECURE_SETTINGS 2>/dev/null
$ADB -s $S uninstall $PKG
$ADB -s $S shell settings put global adb_wifi_enabled 0
# no celular: Depuração sem fio → "Dispositivos pareados" → esquecer o PC de teste
```

---

## 10. Estimativa e saída

- Tempo: 45–60 min por imagem real (mais 20 min por emulador). Prioridade: aparelho do Groot primeiro (define go/no-go), depois emuladores 11–15, depois OEM extra.
- Saída: `docs/spike/resultados.md` com a tabela preenchida, veredito go/no-go, contornos adotados e quaisquer ajustes de SPEC/UI decorrentes. Sem aparelho disponível na F2, registrar bloqueio explícito e seguir a F3 com o fallback manual já especificado.

# Resultados do SPIKE — ADB Wi-Fi auto-religável (`adb_wifi_enabled`)

> Execução da F2 (scrcpy-wifi-companion). Roteiro: `docs/SPIKE-adb-wifi.md`.
> **Bloqueio principal declarado**: o LXC 100 não tem aparelho físico nem emulador viável (sem `/dev/kvm`).
> Nenhum resultado de aparelho foi inventado; o que não pôde ser executado está marcado como **NÃO EXECUTADO — BLOQUEIO**.

## 1. Cabeçalho da execução

| Campo | Valor |
|---|---|
| Data/hora | 2026-12-15 ~11:50 (America/Sao_Paulo) |
| Executor | coder (Hermes Agent, perfil coder) |
| PC | LXC 100 `hermesagent` — Debian, kernel `Linux 7.0.12-1-pve x86_64`, `systemd-detect-virt` = `lxc` |
| adb | 37.0.3 (platform-tools, `/home/hermes/Android/Sdk/platform-tools/adb`, build `16887417`) |
| Sessão ADB | `ANDROID_ADB_SERVER_PORT=5038`, `ADB_MDNS=1`, `ADB_MDNS_OPENSCREEN=0`, `ANDROID_USER_HOME=$HOME/.swc-spike-android` |
| Rede | `eth0 192.168.2.80/24` (interface do LXC); SSID/roteador/VLAN/isolamento de clientes: **não avaliável sem aparelho** |
| Aparelho/imagem | **NENHUM** — `adb devices -l` vazio |
| Emulador | **INVIÁVEL neste host** — sem `/dev/kvm`, sem `/dev/vhost-net`, SDK sem pacote `emulator` e sem `system-images` (ver §3) |
| APK | `com.douglas565.scrcpywifi` 0.1.0 (versionCode 1), `app-debug.apk`, 15.235.174 bytes, SHA-256 `006ffb1f290413805b5c4c7b0ff75cba4db467621350bf67f9ea2cc5cf1d5fc9` |

## 2. O que foi executado (lado PC, sem aparelho)

| Passo | Comando | Resultado observado | Evidência (literal) | Veredito |
|---|---|---|---|---|
| Versão do adb | `adb version` | adb 1.0.41 / 37.0.3 | `Android Debug Bridge version 1.0.41` / `Version 37.0.3-16887417` | OK |
| Servidor isolado | `ANDROID_USER_HOME=... ANDROID_ADB_SERVER_PORT=5038 adb start-server` | daemon sobe na porta 5038 | `* daemon not running; starting now at tcp:5038` / `* daemon started successfully` | OK |
| Status/backend mDNS | `adb server-status` | mDNS habilitado, backend LIBADBMDNS | `mdns_backend: LIBADBMDNS` / `mdns_enabled: true` | OK |
| mDNS check | `adb mdns check` | daemon de descoberta responde | `mdns daemon version [adb discovery 0.0.0]` | OK |
| Dispositivos | `adb devices -l` | nenhum aparelho | `List of devices attached` (vazio) | **BLOQUEIO** |
| Serviços mDNS | `adb mdns services` | nenhum serviço (sem aparelho) | `List of discovered mdns services` (vazio) | **BLOQUEIO** |
| Isolamento de chave (H6) | `ANDROID_USER_HOME=... adb start-server` vs `HOME=... adb start-server` | adb 37.0.3 **ignorou** `ANDROID_USER_HOME` para keystore/known_hosts; mudar `HOME` mudou o caminho | com `ANDROID_USER_HOME=$HOME/.swc-spike-android`: `keystore_path: "/home/hermes/.android/adbkey"`; com `HOME=/tmp/swc-home-1`: `keystore_path: "/tmp/swc-home-1/.android/adbkey"` | Observação p/ F3 (ver §5) |

## 3. Por que o emulador não foi executado

| Verificação | Comando | Saída real |
|---|---|---|
| KVM | `ls -l /dev/kvm` | `No such file or directory` |
| vhost-net | `ls -l /dev/vhost-net` | `No such file or directory` |
| Virtualização do host | `systemd-detect-virt` | `lxc` |
| SDK — emulator | `ls ~/Android/Sdk/emulator` | `No such file or directory` |
| SDK — imagens | `ls ~/Android/Sdk/system-images` | `No such file or directory` |

O roteiro (§5) exige KVM acessível no LXC 100; sem `/dev/kvm` o `emulator` x86_64 não roda de forma utilizável. Instalar `emulator` + `system-images` não resolveria a ausência do KVM. Os testes de emulador (H1–H4, UI) ficam para a máquina do Groot (Windows/Android Studio) ou para o aparelho real.

## 4. Tabela de resultados por hipótese

| ID / hipótese | Passo | Comando | Resultado observado | Evidência | Tempo | Veredito | Observações |
|---|---|---|---|---|---|---|---|
| H1 — `pm grant WRITE_SECURE_SETTINGS` sem root (Android 11–15) | 4.2 | `adb -s <serial> shell pm grant com.douglas565.scrcpywifi android.permission.WRITE_SECURE_SETTINGS` | não executado — sem aparelho/emulador | — (apenas verificação estática: permissão `WRITE_SECURE_SETTINGS` declarada no manifest, confirmada via `aapt dump badging`) | — | **NÃO EXECUTADO — BLOQUEIO** | Comando de cópia exibido no app coberto por teste JUnit (`AdbWifiControllerTest.comandoDeCopiaExato`) |
| H2 — `Settings.Global.putInt("adb_wifi_enabled",1)` liga a depuração sem fio | 4.3 / 4.4 | `adb -s <serial> shell settings put global adb_wifi_enabled 1` + releitura 3 s / 30 s | não executado — sem aparelho | — | — | **NÃO EXECUTADO — BLOQUEIO** | Lógica do fluxo (WRITE → espera 2,5 s → releitura 1/0 → sucesso ou cooldown 300 s) coberta por 9 testes JUnit (`CompanionFlowTest`) |
| H3 — consentimento por rede (“Sempre permitir nesta rede”) | 4.4 | observação do diálogo e do `hero_consent` / `notif_waiting` | não executado — sem aparelho | — | — | **NÃO EXECUTADO — BLOQUEIO** | Contorno B3 já implementado: cooldown 300 s, hero `consent`, notificação `notif_waiting`, botão “Tentar de novo” |
| H4 — FGS `specialUse` sobe após `BOOT_COMPLETED` e reaplica em ≤60 s | 4.5 | `adb reboot` + `settings get global adb_wifi_enabled` + `dumpsys activity services` | não executado — sem aparelho | — (manifest: `CompanionService` `foregroundServiceType="specialUse"` + property `PROPERTY_SPECIAL_USE_FGS_SUBTYPE`; `BootReceiver` com `BOOT_COMPLETED`/`MY_PACKAGE_REPLACED`, confirmados no manifest/APK) | — | **NÃO EXECUTADO — BLOQUEIO** | Tratamento de `ForegroundServiceStartNotAllowedException` implementado no `BootReceiver` (notificação orientando abrir o app) |
| H5 — após reboot a porta muda, `_adb-tls-connect._tcp` reaparece e o PC reconecta sem novo pareamento | 4.6 | `adb mdns services` antes/depois do reboot | não executado — sem aparelho | `adb mdns check` OK no PC, fila vazia (sem dispositivo na rede) | — | **NÃO EXECUTADO — BLOQUEIO** | App descobre `_adb-tls-connect._tcp` e `_adb-tls-pairing._tcp` via `NsdManager` (`AdbNsdDiscovery`) e exibe os endpoints copiáveis |
| H6 — `adb mdns services` → `adb pair host:porta código` → `adb connect` com chave isolada | 4.6 | `adb pair` / `adb connect` / `adb devices -l` | não executado — sem aparelho | Nenhum serviço/endpoint para parear | — | **NÃO EXECUTADO — BLOQUEIO** | Ver observação de isolamento de chave em §5 |
| Matriz de imagens (Android 11/30, 12/31-32, 13/33, 14/34, 15/35, OEM do Groot) | §3 | emulador/aparelho | não executado — sem aparelho e sem emulador | — | — | **NÃO EXECUTADO — BLOQUEIO** | Android 16/17 (bônus) idem |

### 4.1 Verificações estáticas do APK (evidência indireta, não substitui aparelho)

Comando: `aapt dump badging android/app/build/outputs/apk/debug/app-debug.apk`

- `package: name='com.douglas565.scrcpywifi' versionCode='1' versionName='0.1.0'`
- `sdkVersion:'30'` / `targetSdkVersion:'36'` / `compileSdkVersion='36'`
- `application-label:'Scrcpy Wi-Fi'`
- Permissões declaradas: `INTERNET`, `ACCESS_NETWORK_STATE`, `ACCESS_WIFI_STATE`, `FOREGROUND_SERVICE`, `FOREGROUND_SERVICE_SPECIAL_USE`, `POST_NOTIFICATIONS`, `RECEIVE_BOOT_COMPLETED`, `WRITE_SECURE_SETTINGS`, `REQUEST_IGNORE_BATTERY_OPTIMIZATIONS` (+ `com.douglas565.scrcpywifi.DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION`, permissão interna de assinatura adicionada pelo AndroidX Core)
- `launchable-activity: name='com.douglas565.scrcpywifi.MainActivity'`

Testes locais: `./gradlew :app:testDebugUnitTest :app:assembleDebug --no-daemon` → **BUILD SUCCESSFUL**, **25 testes / 0 falhas** (AdbWifiControllerTest 3, CompanionFlowTest 9, CompanionPolicyTest 8, WirelessDebugTest 5). Evidências completas em `runs/` (log do Gradle, XMLs de teste, `aapt`, sha256).

## 5. Veredito go/no-go

**GO condicional — pendente de validação em hardware (não é GO fechado).**

- O SPIKE §7 só permite **GO** com H1–H6 aprovados nas imagens obrigatórias (11–15) **e** no aparelho do Groot. Isso **não foi possível** neste host: não há aparelho físico nem emulador viável. Portanto **H1–H6 estão NÃO EXECUTADOS — BLOQUEIO**, e o critério AC5 (setting = 1 em ≤60 s após reboot) permanece **não verificado**.
- **Recomendação**: seguir para a F3 (desktop) mantendo o fallback manual IP:porta já especificado na SPEC, e tratar a validação no aparelho do Groot como **gate obrigatório da F4** (prioridade: OEM do Groot; depois 11–15 em emulador na máquina do Groot/Android Studio).
- Se o aparelho do Groot falhar em H1/H2 sem contorno, ou 2+ OEMs falharem, reabrir a ADR (§4/§12) conforme o §7 do roteiro.

### Contornos já adotados no APK (F2)

| Nível | Situação | Contorno implementado |
|---|---|---|
| B3 | Diálogo de consentimento por rede | Cooldown de 300 s após releitura 0; hero `consent` com botão “Abrir depuração sem fio” + “Tentar de novo”; notificação `notif_waiting` com ações “Tentar de novo” e “Desligar”; `lastError="consent_required"` nos detalhes |
| — | mDNS indisponível/roteador com isolamento | Endereço `IP:porta` atual (`_adb-tls-connect._tcp`) e “Endereço de pareamento” (`_adb-tls-pairing._tcp`) exibidos e copiáveis para o fallback manual do PC |
| B1/B2 | OEM reverte escrita em background | Atalhos “Abrir depuração sem fio” (intent com fallback para Opções do desenvolvedor → Configurações), “Abrir opções do desenvolvedor”, “Desativar otimização de bateria”; notificação orienta o consentimento. `TileService` (B2) fica fora do v1, conforme SPEC |
| B4 | Android sem Depuração sem fio | Fora do v1; fallback `adb tcpip` clássico permanece documentado no SPIKE §8 para decisão futura |

### Observação para a F3 (isolamento de chave ADB)

No LXC 100 (Linux), o `adb` 37.0.3 **ignorou `ANDROID_USER_HOME`** para `keystore_path`/`known_hosts_path` (continuou usando `$HOME/.android`); alterar `HOME` mudou o caminho. Antes de prometer o isolamento descrito em `buildAdbEnv` (SPEC §3.2), a F3 deve validar no `adb.exe` do Windows se `ANDROID_USER_HOME` é respeitado; se não for, isolar via `USERPROFILE`/`HOME` no ambiente do processo (ou documentar a limitação). Isso não bloqueia a F3, mas afeta o critério de “chave ADB isolada” (H6).

## 6. O que falta executar (com aparelho do Groot)

1. `spike` §4.1–4.2: baseline + `adb install -r app-debug.apk` + `pm grant` + `dumpsys package | grep WRITE_SECURE_SETTINGS` (antes/depois/reboot).
2. §4.3–4.4: `settings put/get global adb_wifi_enabled`, `getprop persist.adb.tls_server.enable`, `getprop service.adb.tls.port`, `adb mdns services`; ligar o switch no app e observar reaplicação ≤60 s; `dumpsys activity services`; `logcat`.
3. §4.5: reboot (cenários A/B/C), tempos t0/t30/t60, FGS no boot (Android 15), troca de rede.
4. §4.6: pareamento (`adb pair` com código `••••••`) e reconexão sem novo pareamento; isolamento de chave no Windows.
5. Preencher a tabela da §4 deste arquivo com os resultados reais e revisar o veredito para GO/NO-GO definitivo (gate da F4 / AC5 / AC12).

## 7. Limpeza

Nada foi instalado ou alterado em aparelho (não havia aparelho). No host, apenas a sessão ADB isolada na porta 5038 foi iniciada e encerrada (`adb kill-server`); diretório `~/.swc-spike-android` criado para o teste de `ANDROID_USER_HOME`.

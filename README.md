# Scrcpy Wi-Fi Companion

Aplicativo para **Windows 10/11 x64** que espelha a tela e o áudio de um celular **Android 11+** no PC pelo Wi‑Fi, usando o [scrcpy](https://github.com/Genymobile/scrcpy) — sem cabo e sem precisar digitar IP e porta a cada conexão. Inclui um **app companheiro Android** que mantém a Depuração sem fio ligada (inclusive depois de reiniciar o celular).

> Status: **v0.1.0 publicada** — repositório público, CI do GitHub Actions verde (ubuntu → testes JUnit + APK; windows → `npm test` + `.exe` NSIS) e Release [v0.1.0](https://github.com/douglas565/scrcpy-wifi-companion/releases/tag/v0.1.0) com o instalador, o APK e os hashes. `npm test` 89/89. **Pendente**: teste em aparelho físico (ver “Limitações” e “Solução de problemas”).

## O que vem no pacote

- `ScrcpyWifiCompanion-Setup-0.1.0.exe` — instalador Windows x64 (NSIS), sem assinatura digital (ver SmartScreen abaixo). Já traz embutidos:
  - `resources/vendor/scrcpy/` — scrcpy 5.1 + `adb.exe` 37.0.4 (Windows x64);
  - `resources/companion.apk` — app companheiro Android 0.1.0;
  - `LICENSE`, `NOTICE`, `licenses/Apache-2.0.txt`.
- `scrcpy-wifi-companion-0.1.0-debug.apk` — o app companheiro para instalar no celular (também instalável pelo próprio app do PC).

## Requisitos

| Onde | Requisito |
|---|---|
| PC | Windows 10 ou 11, **64 bits (x64)**; celular e PC na **mesma rede Wi‑Fi** (mesma sub‑rede, sem isolamento de clientes) |
| Celular | Android **11 ou superior** (API 30+); Opções do desenvolvedor e **Depuração sem fio** ativadas |
| Permissão extra | `WRITE_SECURE_SETTINGS` no app companheiro (concedida pelo botão “Instalar app companheiro” ou pelo comando `adb` abaixo) |
| Espaço | ~400 MB instalado |

## Instalação passo a passo

### 1. Instalar no PC

1. Baixe `ScrcpyWifiCompanion-Setup-0.1.0.exe` e dê duplo clique.
2. Se o Windows mostrar **“O Windows protegeu o seu PC”** (SmartScreen, porque o instalador não é assinado): clique em **Mais informações** → **Executar assim mesmo**.
3. Escolha a pasta de instalação (ou aceite a padrão) e clique em **Instalar**.
4. Ao final, abra o atalho **Scrcpy Wi-Fi** criado na área de trabalho (ou pelo menu Iniciar).

### 2. Preparar o celular (Android)

1. **Ativar as Opções do desenvolvedor:** abra **Configurações** → **Sobre o telefone** → toque **7 vezes** em **Número da versão** (em alguns aparelhos: **Informações do software** → **Número da versão**; em Xiaomi: **Versão do MIUI/HyperOS**). Digite o PIN/senha quando pedir.
2. Volte para **Configurações** → **Sistema** → **Opções do desenvolvedor** (em alguns Samsung: **Configurações** → **Sobre o telefone** → **Informações do software**; procure “Opções do desenvolvedor” na busca das Configurações).
3. Ligue **Depuração sem fio**. Se o seu aparelho pedir, ligue também **Depuração USB**.
4. Confirme que o celular está no mesmo Wi‑Fi do PC.
5. **Parear (só na primeira vez, ou quando o pareamento expirar):** ainda em **Opções do desenvolvedor**, toque em **Depuração sem fio** → **Parear dispositivo com código de pareamento**. Vai aparecer um **endereço IP:porta** e um **código de 6 números**.
   - Deixe essa janela **aberta**.
   - No PC, com o app aberto, clique em **Procurar celular**. Quando aparecer “Celular encontrado”, clique em **Parear**, digite os **6 números** e clique em **Parear e conectar**.
   - Se o app não encontrar o celular na rede, use **Inserir IP e porta**: digite o endereço da tela **Depuração sem fio** (o “Endereço IP e porta” que aparece ali, ex.: `192.168.0.23:41023`).

> Dica: o app também mostra o endereço de pareamento detectado na rede (linha “Endereço de pareamento”).

### 3. Conceder a permissão do app companheiro

O app companheiro só consegue religar a Depuração sem fio depois de reiniciar se tiver `WRITE_SECURE_SETTINGS`. Há dois caminhos:

- **Pelo app do PC (recomendado):** com o celular conectado, clique em **Instalar app companheiro**. O app instala o APK e roda o `pm grant` sozinho.
- **Manual (se instalar o APK na mão):** com o celular conectado (USB ou já pareado pelo Wi‑Fi), rode uma vez no PC, no Prompt de Comando:

  ```
  adb shell pm grant com.douglas565.scrcpywifi android.permission.WRITE_SECURE_SETTINGS
  ```

  O `adb.exe` está dentro da pasta de instalação, em `resources\vendor\scrcpy\adb.exe` (ou use o `adb` do seu Android SDK). Exemplo com o caminho completo:

  ```
  "C:\Users\<seu-usuario>\AppData\Local\Programs\Scrcpy Wi-Fi Companion\resources\vendor\scrcpy\adb.exe" shell pm grant com.douglas565.scrcpywifi android.permission.WRITE_SECURE_SETTINGS
  ```

Depois, abra o app **Scrcpy Wi-Fi** no celular, ligue o interruptor **“Religar após reiniciar”** e, se pedir, toque em **“Desativar otimização de bateria”**.

## Como usar

1. Abra **Scrcpy Wi-Fi** no PC.
2. Clique em **Procurar celular** (ação principal, logo abaixo do cartão de status).
   - Se o celular já estiver pareado e visível, a conexão acontece sozinha.
   - Se for a primeira vez, o app mostra **Celular encontrado** → **Parear** → digite o código de 6 números → **Parear e conectar**.
3. Quando o celular conectar, clique em **Iniciar espelhamento**. A janela do scrcpy abre com vídeo e áudio; **Parar espelhamento** encerra o espelhamento mantendo a conexão, e **Desconectar** encerra tudo.
4. Se a conexão cair, o app tenta reconectar sozinho (até 12 tentativas com espera crescente); **Tentar agora** força a tentativa e **Parar** cancela.
5. Em **Configurações** (ícone ⚙) você ajusta: iniciar espelhamento automaticamente, reconectar automaticamente, fonte do áudio (Automático / Capturar reprodução no Android 13+ / Saída do celular no Android 11+ / Sem áudio), manter o som no celular, codec, tamanho máximo de vídeo, taxa de bits e tema.
6. O cartão **Registro** mostra os últimos eventos e o botão **Copiar diagnóstico** copia tudo para a área de transferência (bom para pedir ajuda).

Onde ficam os arquivos no PC: `%APPDATA%\ScrcpyWifiCompanion\config.json` e `%APPDATA%\ScrcpyWifiCompanion\logs\`.

## Limitações conhecidas

- **Apps com DRM / `FLAG_SECURE`** (Netflix, Disney+, bancos, alguns apps de streaming) aparecem **pretos** no espelhamento. Isso é uma proteção do Android, não um defeito do app; o scrcpy não contorna.
- **Áudio:** capturar o som “de reprodução” (sem eco) só funciona no **Android 13+**. No Android 11/12 o app usa a saída de áudio do celular (pode haver pequena latência ou variação de volume). Alguns apps bloqueiam a captura de áudio.
- **Fabricantes (OEM) e bateria:** Xiaomi, Samsung, Huawei, Motorola e outros podem pausar ou encerrar o app companheiro em segundo plano. Para o “Religar após reiniciar” funcionar de forma confiável, permita **sem restrição de bateria** (o app tem o botão “Desativar otimização de bateria”), deixe a notificação permanente ativa e, em Xiaomi, permita “Iniciar automaticamente”. Mesmo assim, a religação após o boot pode ser bloqueada pelo sistema em alguns modelos — nesse caso abra o app Scrcpy Wi-Fi no celular e ligue o interruptor.
- **SmartScreen:** o instalador **não é assinado** (não há certificado de code signing). O Windows vai mostrar um aviso na primeira execução; use **Mais informações → Executar assim mesmo**. O código é aberto (MIT) e as hashes estão em `SHA256SUMS.txt`.
- **mDNS / isolamento de clientes:** roteadores com “isolamento de clientes/AP isolation”, redes de convidados ou VLANs diferentes entre PC e celular impedem a descoberta automática e a conexão direta. Use a mesma rede (mesmo SSID e sub‑rede) ou, se a rede permitir tráfego entre clientes, use **Inserir IP e porta**.
- **Depuração sem fio muda de porta** a cada ativação/reboot; por isso o app usa descoberta mDNS e o app companheiro exibe o endereço atual.
- **Só Windows x64**: não há pacote para Windows ARM, x86, Linux ou macOS nesta versão. Não há app para iOS.
- **Instalador grande (~134 MB)**: leva Electron + scrcpy + adb + APK.

## Solução de problemas

| Sintoma | O que conferir |
|---|---|
| **“Ainda não achamos o celular”** / não encontra | Celular e PC no mesmo Wi‑Fi? Depuração sem fio ligada e com a tela de Configurações aberta pelo menos uma vez? Roteador sem isolamento de clientes? Firewall do Windows na rede privada? Teste **Inserir IP e porta** com o endereço mostrado na Depuração sem fio do celular. |
| **Código de 6 dígitos inválido/recusado** | A janela “Parear dispositivo com código” precisa estar aberta no celular; o código expira em poucos minutos. Reabra a janela e tente de novo (após 3 erros o app pede novo pareamento). |
| **“O celular apareceu na rede, mas não aceitou a conexão”** | Desligue e religue a Depuração sem fio; confirme o pareamento; em último caso remova o pareamento do PC nas opções do celular e pareie de novo. |
| **Tela preta em um app específico** | Proteção DRM/`FLAG_SECURE` do app — limitação do Android (não tem correção). |
| **Sem áudio** | Em Android 11/12 use a fonte “Saída do celular” (ou Automático); no Android 13+ use “Capturar reprodução”. Confira se o app não é “Sem áudio”. |
| **Reconexão após reiniciar o celular não funciona** | Rode o `pm grant` (seção 3), confira a permissão em Configurações do Android → Apps → Scrcpy Wi-Fi → Permissões (caso apareça), desative a otimização de bateria e permita início automático. |
| **Windows bloqueou o instalador** | SmartScreen: **Mais informações → Executar assim mesmo**. Confira a hash em `SHA256SUMS.txt`. |
| **Preciso de ajuda com detalhes** | No app: **Copiar diagnóstico**; no PC os logs ficam em `%APPDATA%\ScrcpyWifiCompanion\logs\`. |

## Desenvolvimento e build

```bash
# Android (LXC 100)
export ANDROID_HOME="$HOME/Android/Sdk"
cd android
./gradlew :app:testDebugUnitTest :app:assembleDebug --no-daemon   # 25 testes JUnit

# Desktop
cd desktop
npm ci
npm run fetch:scrcpy        # baixa scrcpy-win64-v5.1.zip, valida tamanho + SHA-256
npm run verify:checksums
npm test                    # node --test → 89 testes
npm run bundle:apk          # copia o APK para resources/companion.apk
npm run dist:win            # electron-builder NSIS x64 → dist/ScrcpyWifiCompanion-Setup-0.1.0.exe
npm run dist:dir            # alternativa sem instalador (pasta dist/win-unpacked)
```

Notas do build local (LXC 100):

- `electron-builder@26.18.0` **não aceita `win.arch`** no YAML (o schema rejeita a chave); o x64 vem do `--x64` do script `dist:win`.
- Em Linux o `dist:win` precisa de **wine + display**: rode sob `xvfb-run -a npm run dist:win` (sem display o wine falha em `nodrv_CreateWindow` ao gerar o desinstalador).
- Evidências de execução (logs) ficam em `runs/` (não versionado).

## Release local (0.1.0)

A pasta `release/0.1.0/` (não versionada) contém:

```
release/0.1.0/
  ScrcpyWifiCompanion-Setup-0.1.0.exe       instalador Windows x64
  scrcpy-wifi-companion-0.1.0-debug.apk     app companheiro Android
  SHA256SUMS.txt                            hashes SHA-256
  LEIA-ME.txt                               instruções curtas
release/scrcpy-wifi-companion-0.1.0-local.zip
```

## Documentação

- `docs/adr/ADR-0001-arquitetura.md` — decisões de arquitetura
- `docs/SPEC-tecnica.md` — contrato de implementação
- `docs/SPIKE-adb-wifi.md` e `docs/spike/resultados.md` — verificação de `adb_wifi_enabled`
- `docs/ui/` — design system, wireframes e screenshots (420×640)
- `docs/notas-F3.md` e `docs/notas-F4.md` — decisões de implementação

## Créditos e licenças

- **[scrcpy](https://github.com/Genymobile/scrcpy) 5.1** — © Genymobile / Romain Vimont — **Apache License 2.0**. Texto completo em `docs/licenses/Apache-2.0.txt` e, no instalador, em `resources/vendor/scrcpy/LICENSE.txt`.
- **Android SDK Platform-Tools / adb 37.0.4** (incluído no pacote do scrcpy) — © The Android Open Source Project — **Apache License 2.0**.
- **Electron 45.7.0 / Chromium** — licenças MIT (Electron) e BSD-style (Chromium), incluídas pelo electron-builder no instalador (`LICENSE.electron.txt`, `LICENSES.chromium.html`).
- **Scrcpy Wi-Fi Companion** (este projeto) — **MIT** © 2026 Douglas — ver `LICENSE`. Atribuições de terceiros em `NOTICE`.

Este projeto não é afiliado ao Google, à Genymobile ou ao scrcpy; “Android” é marca do Google LLC.

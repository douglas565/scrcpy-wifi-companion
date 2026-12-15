# Notas da F3 — desktop completo

Decisões tomadas onde o wireframe/SPEC deixava margem, registradas para a F4:

1. **Fluxo de pareamento no renderer**: o evento `USER_PAIR` da máquina de estados é disparado pelo orquestrador quando `app:pair` é chamado com o código. Para o usuário digitar o código ainda em `DESCOBERTO`, o renderer mantém um estado local `localPairing` que exibe o cartão de código e os botões “Parear e conectar” / “Cancelar”; ao enviar, chama `window.companion.pair({ code })` e o main faz a transição real. `PAIR_FAIL` com `code_invalid` mantém o valor digitado e mostra o erro inline (até 3 tentativas → `E_PAIR_FAILED`).
2. **`ERRO` sem `status` no dicionário**: a SPEC §3.8 não define `status` para `ERRO`; a pílula usa o título do erro atual (`snapshot.error.title`) e o `title` fixo “Algo saiu do caminho”.
3. **`USER_STOP`**: de qualquer estado vai para `DESCONECTADO`, zera `attempt`, `resumeMirror=false`, `pairFailures`, e emite `CANCEL_RETRY`, `STOP_SCRCPY` e `STOP_DISCOVERY`.
4. **`LOGGER`**: `child('adb')` gera o módulo `app.adb` (logger raiz é `app`); a sanitização mascara 6 dígitos em `data` quando a mensagem ou os campos `code`/`pin` indicam pareamento (além da regra por linha do `sanitize`).
5. **`RUNNER`**: `started` é emitido por linha `INFO: Device:` ou pela janela de 4 s (o que vier primeiro); `exit` carrega `{code, signal, uptimeMs}`. O fallback de áudio do orquestrador segue `opus → aac`, depois `playback → output`, depois `--no-audio` com aviso `AUDIO_DISABLED`.
6. **Config**: `applyPatch` faz whitelist/validação e descarta qualquer chave `code`/`pin`/`token`/`password`/`secret`/`pairingCode`, mesmo que venha no objeto base; `saveConfig` grava em `.tmp` e usa `rename` atômico.
7. **Smoke sem display**: a janela real (Electron + preload + renderer) é exercitada com `COMPANION_SMOKE=1 xvfb-run …`; o main envia snapshots sintéticos pelos canais IPC e captura PNGs em `docs/ui/screenshots/` (420×640). No LXC 100 os binários `adb.exe`/`scrcpy.exe` são Windows e não executam — o smoke cobre a UI e o fluxo de estado, não o pareamento real.
8. **Persistência de janela**: redimensionamento é salvo com debounce de 500 ms em `config.ui.window`, respeitando mínimo 420×640.

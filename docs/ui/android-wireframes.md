# Wireframes — APK "Scrcpy Wi-Fi" (Android, pt‑BR)

> Activity única (`MainActivity`), `NestedScrollView`, Material 3. Largura de referência 360 dp (uma coluna; gutter 16 dp). Em `sw600dp` (tablet/landscape): 2 colunas (hero + endereço | switch + atalhos + como funciona). Os quatro estados do briefing aparecem aqui como **Desconectado** (sem permissão/desligado), **Pareando** (pareamento aberto no celular), **Transmitindo** (depuração ativa / pronta para o PC) e **Erro** (consentimento pendente; variante sem Wi‑Fi). Tokens em `00-design-system.md`.

Precedência do hero: `no_permission` > `no_wifi` > `pairing` > `consent` > `off` > `active`.

---

## 1. Desconectado — sem permissão, switch desligado

```
┌──────────────────────────────────────────┐
│  Scrcpy Wi-Fi                       [⋮]  │  app bar 64 dp
├──────────────────────────────────────────┤
│  ┌────────────────────────────────────┐  │
│  │  ⚠   Falta uma permissão           │  │  hero âmbar
│  │  O app precisa de um comando único │  │  (warning-soft)
│  │  no PC para ligar a depuração sem  │  │
│  │  fio sozinho.                      │  │
│  └────────────────────────────────────┘  │
│                                          │
│  ENDEREÇO PARA O PC                      │
│  ┌────────────────────────────────────┐  │
│  │ Aguardando o sistema…              │  │  surface-muted
│  └────────────────────────────────────┘  │
│                                          │
│  MANTER LIGADA                           │
│  ┌────────────────────────────────────┐  │
│  │ Religar após reiniciar        (○)  │  │  switch OFF
│  │ Quando o Wi-Fi voltar ou o celular │  │
│  │ reiniciar, o app tenta ligar de    │  │
│  │ novo.                              │  │
│  └────────────────────────────────────┘  │
│                                          │
│  PERMISSÃO NECESSÁRIA                    │
│  ┌────────────────────────────────────┐  │
│  │ Copie o comando e rode uma vez no  │  │
│  │ PC com o celular conectado por USB │  │
│  │ ou já pareado.                     │  │
│  │                                    │  │
│  │ adb shell pm grant                 │  │  bloco mono
│  │ com.douglas565.scrcpywifi \        │  │  (selecionável)
│  │ android.permission.\               │  │
│  │ WRITE_SECURE_SETTINGS              │  │
│  │            [ Copiar comando ]      │  │
│  └────────────────────────────────────┘  │
│                                          │
│  ATALHOS                                 │
│  ┌────────────────────────────────────┐  │
│  │   Abrir depuração sem fio          │  │  OutlinedButton
│  └────────────────────────────────────┘  │
│  ┌────────────────────────────────────┐  │
│  │   Abrir opções do desenvolvedor    │  │
│  └────────────────────────────────────┘  │
│                                          │
│  COMO FUNCIONA                           │
│  1. Rode o comando acima uma vez.        │
│  2. Ligue o interruptor “Religar após    │
│     reiniciar”.                          │
│  3. No PC, abra o Scrcpy Wi-Fi e toque   │
│     em “Procurar celular”.               │
└──────────────────────────────────────────┘
```

Notas:
- Sem permissão, o cartão de comando é o foco; o switch pode ficar desabilitado (com texto de apoio) ou ligar e mostrar o mesmo cartão — preferir **desabilitado com aviso** até a permissão existir.
- Sem permissão e sem switch, o hero é `no_permission`. Com permissão e switch OFF: hero `off` ("Depuração sem fio desligada" / "Ative o interruptor abaixo para o app manter a depuração sem fio ligada."), e o cartão de permissão some.

---

## 2. Pareando — "Pareamento aberto" (janela de pareamento ativa no celular)

```
┌──────────────────────────────────────────┐
│  Scrcpy Wi-Fi                       [⋮]  │
├──────────────────────────────────────────┤
│  ┌────────────────────────────────────┐  │
│  │  ◐   Pareamento aberto             │  │  hero azul (info)
│  │  No PC, escolha “Parear” e digite  │  │
│  │  o código de 6 números que aparece │  │
│  │  no celular.                       │  │
│  └────────────────────────────────────┘  │
│                                          │
│  ENDEREÇO DE PAREAR                      │
│  ┌────────────────────────────────────┐  │
│  │ 192.168.0.23:37215       [ Copiar ]│  │  mono, selecionável
│  └────────────────────────────────────┘  │
│                                          │
│  ENDEREÇO PARA O PC                      │
│  ┌────────────────────────────────────┐  │
│  │ 192.168.0.23:41023       [ Copiar ]│  │
│  └────────────────────────────────────┘  │
│  Use este endereço se o app do PC não    │
│  encontrar o celular sozinho.            │
│                                          │
│  MANTER LIGADA                           │
│  ┌────────────────────────────────────┐  │
│  │ Religar após reiniciar        (●)  │  │  switch ON
│  │ Quando o Wi-Fi voltar ou o celular │  │
│  │ reiniciar, o app tenta ligar de    │  │
│  │ novo.                              │  │
│  └────────────────────────────────────┘  │
│                                          │
│  ATALHOS                                 │
│  [ Abrir depuração sem fio          ]    │
│  [ Abrir opções do desenvolvedor    ]    │
│  [ Desativar otimização de bateria  ]    │
│                                          │
│  DETALHES ▸                              │
│  Última verificação: 14:31               │
└──────────────────────────────────────────┘
```

Notas:
- O cartão "ENDEREÇO DE PAREAR" só aparece enquanto o `NsdManager` vê `_adb-tls-pairing._tcp` (a janela de pareamento está aberta). Ele dá o `IP:porta` para o fallback manual do PC.
- O app **não** lê nem exibe o código de 6 números (ele só existe na tela do sistema).
- "Abrir depuração sem fio" leva à tela do sistema; a tela de pareamento é aberta pelo usuário dentro dela ("Parear dispositivo com código de pareamento").

---

## 3. Transmitindo — depuração ativa, pronta para o PC

```
┌──────────────────────────────────────────┐
│  Scrcpy Wi-Fi                       [⋮]  │
├──────────────────────────────────────────┤
│  ┌────────────────────────────────────┐  │
│  │  ✓   Depuração sem fio ativa        │  │  hero verde
│  │  O celular está visível na rede.   │  │  (success-soft)
│  │  Abra o Scrcpy Wi-Fi no PC para    │  │
│  │  espelhar.                         │  │
│  └────────────────────────────────────┘  │
│                                          │
│  ENDEREÇO PARA O PC                      │
│  ┌────────────────────────────────────┐  │
│  │ 192.168.0.23:41023       [ Copiar ]│  │
│  └────────────────────────────────────┘  │
│  Use este endereço se o app do PC não    │
│  encontrar o celular sozinho.            │
│                                          │
│  MANTER LIGADA                           │
│  ┌────────────────────────────────────┐  │
│  │ Religar após reiniciar        (●)  │  │
│  │ Quando o Wi-Fi voltar ou o celular │  │
│  │ reiniciar, o app tenta ligar de    │  │
│  │ novo.                              │  │
│  └────────────────────────────────────┘  │
│                                          │
│  ATALHOS                                 │
│  [ Abrir depuração sem fio          ]    │
│  [ Abrir opções do desenvolvedor    ]    │
│  [ Desativar otimização de bateria  ]    │
│                                          │
│  COMO FUNCIONA                           │
│  1. O app mantém a depuração sem fio     │
│     ligada enquanto o Wi-Fi estiver ativo│
│  2. No PC, abra o Scrcpy Wi-Fi.          │
│  3. Se o PC não achar o celular, use o   │
│     endereço acima.                      │
│                                          │
│  DETALHES ▸                              │
│  Última verificação: 14:32               │
└──────────────────────────────────────────┘
```

Notas:
- "Transmitindo" no APK = **ativo e anunciado na rede** (`adb_wifi_enabled=1`, serviço `_adb-tls-connect._tcp` visível). Quem transmite vídeo/áudio é o `scrcpy.exe` no PC.
- Sem endereço resolvido ainda: `Aguardando o sistema…` + texto de apoio "Se demorar, ligue e desligue a Depuração sem fio."
- Notificação persistente correspondente:

```
┌──────────────────────────────────────────┐
│  Scrcpy Wi-Fi ativo                      │
│  Depuração sem fio ligada ·              │
│  192.168.0.23:41023                      │
│                              [ Desligar ]│
└──────────────────────────────────────────┘
```

---

## 4. Erro — consentimento pendente na rede

```
┌──────────────────────────────────────────┐
│  Scrcpy Wi-Fi                       [⋮]  │
├──────────────────────────────────────────┤
│  ┌────────────────────────────────────┐  │
│  │  !   A rede precisa da sua         │  │  hero âmbar
│  │      permissão                     │  │
│  │  Toque em “Abrir depuração sem     │  │
│  │  fio” e permita nesta rede. Marque │  │
│  │  “Sempre permitir nesta rede”.     │  │
│  └────────────────────────────────────┘  │
│                                          │
│  ┌────────────────────────────────────┐  │
│  │      Abrir depuração sem fio       │  │  Primary
│  └────────────────────────────────────┘  │
│  [ Tentar de novo ]                      │  │  Secondary
│                                          │
│  ENDEREÇO PARA O PC                      │
│  ┌────────────────────────────────────┐  │
│  │ Aguardando o sistema…              │  │
│  └────────────────────────────────────┘  │
│                                          │
│  MANTER LIGADA                           │
│  ┌────────────────────────────────────┐  │
│  │ Religar após reiniciar        (●)  │  │
│  └────────────────────────────────────┘  │
│                                          │
│  DETALHES ▾                              │
│  Última falha: o sistema recusou a       │
│  ativação automática às 14:32.           │
│  Última verificação: 14:32               │
└──────────────────────────────────────────┘
```

Variante **sem Wi‑Fi** (mesmo layout, outro hero):

```
│  ┌────────────────────────────────────┐  │
│  │  !   Sem Wi-Fi                     │  │  hero âmbar
│  │  Conecte o celular a uma rede      │  │
│  │  Wi-Fi para a depuração sem fio    │  │
│  │  funcionar.                        │  │
│  └────────────────────────────────────┘  │
│  [ Abrir configurações de Wi-Fi ]        │  (opcional: Settings.ACTION_WIFI_SETTINGS)
```

Notas:
- O estado de consentimento é detectado quando, após escrever `adb_wifi_enabled=1`, a releitura (2,5 s) devolve 0. Cooldown de 5 min evita repetir a escrita; "Tentar de novo" força uma tentativa.
- "Abrir depuração sem fio" tenta `Intent("android.settings.WIRELESS_DEBUGGING_SETTINGS")` e cai para `Settings.ACTION_APPLICATION_DEVELOPMENT_SETTINGS` e depois `Settings.ACTION_SETTINGS` (try/catch).
- Detalhes recolhidos mostram `Última falha` e `Última verificação` (`detail_last_error`, `detail_last_check`).

---

## 5. Matriz de estados (Android)

| Estado | Condição | Hero | Ações principais |
|---|---|---|---|
| `no_permission` | `WRITE_SECURE_SETTINGS` não concedida | "Falta uma permissão" (âmbar) | Copiar comando; abrir depuração sem fio; opções do desenvolvedor |
| `no_wifi` | sem rede Wi‑Fi | "Sem Wi‑Fi" (âmbar) | Abrir Wi‑Fi; tentar de novo |
| `pairing` | `_adb-tls-pairing._tcp` visível | "Pareamento aberto" (azul) | Copiar endereços |
| `consent` | escrita revertida (releitura 0) | "A rede precisa da sua permissão" (âmbar) | Abrir depuração sem fio; tentar de novo |
| `off` | permissão ok, switch off / `adb_wifi_enabled=0` | "Depuração sem fio desligada" (neutro) | Ligar switch |
| `active` | `adb_wifi_enabled=1` e/ou `_adb-tls-connect._tcp` visível | "Depuração sem fio ativa" (verde) | Copiar endereço; atalhos |

Todas as telas: app bar 64 dp com overflow `[⋮]` (Sobre, Abrir logs internos/estado, Política de privacidade local), gutter 16 dp, cartões com raio 16 dp, botões ≥48 dp, textos de `strings.xml` (SPEC §5.3).

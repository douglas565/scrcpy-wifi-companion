# Wireframes — Desktop "Scrcpy Wi-Fi Companion" (pt‑BR)

> Janela mínima **420×640**; default 480×760. Diagramas "compactos" representam 420–479 px (coluna única). "Wide" representa ≥1024 px (grid 2 colunas, máx. 1120 px centralizado). Entre 720–1023 px: mesma coluna do compacto, centralizada com máx. 640 px e gutter 24. Rótulos entre `[ ]` são botões; `▾` são seletores; `(●)` switches. Tokens em `00-design-system.md`.

Legenda de estados: **DESCONECTADO** (ocioso/procurando) · **DESCOBERTO** (vira o CTA "Parear" no mesmo esqueleto do desconectado) · **PAREANDO** · **CONECTADO** (transição automática para transmitindo; mesmo cartão do transmitindo com botão "Iniciar espelhamento") · **TRANSMITINDO** · **RECONEXIONANDO** (banner sobre transmitindo) · **ERRO**.

---

## 1. Compacto (420 px)

### 1.1 DESCONECTADO

```
┌────────────────────────────────────────────────────────┐
│ ◉ Scrcpy Wi-Fi                              [☀] [⚙]  │  header 48 px
├────────────────────────────────────────────────────────┤
│                                                        │
│                     ╭───────────╮                      │
│                     │  ▢   )))  │   ilustração (SVG)   │
│                     ╰───────────╯                      │
│                                                        │
│  Vamos conectar seu celular                            │  h1 26/32
│                                                        │
│  Deixe o celular e o PC na mesma rede Wi-Fi.           │  body 14/20
│  O app encontra o aparelho sozinho e inicia o          │
│  espelhamento com vídeo e áudio.                       │
│                                                        │
│  ┌──────────────────────────────────────────────────┐  │
│  │ ● Desconectado        Procurando na rede…        │  │  StatusPill
│  └──────────────────────────────────────────────────┘  │
│                                                        │
│  ┌──────────────────────────────────────────────────┐  │
│  │ ① Ligue a Depuração sem fio no celular           │  │  StepList
│  │ ② Instale o app Scrcpy Wi-Fi no celular          │  │
│  │    (só na primeira vez)                          │  │
│  │ ③ Toque em “Procurar celular” — o resto é        │  │
│  │    com a gente                                   │  │
│  └──────────────────────────────────────────────────┘  │
│                                                        │
│  ┌──────────────────────────────────────────────────┐  │
│  │               Procurar celular                   │  │  Primary
│  └──────────────────────────────────────────────────┘  │
│                                                        │
│  [      Inserir IP e porta manualmente      ]          │  Secondary
│                                                        │
│  ▸ Como instalar o app no celular                      │  link/expansor
│  ────────────────────────────────────────────────────  │
│  Versão 0.1.0 · scrcpy 5.1 · adb 37.0.4                │  rodapé
└────────────────────────────────────────────────────────┘
```

Comportamento:
- Ao abrir, a descoberta já está ativa; o pill mostra "Procurando na rede…". Após 12 s sem serviço, o pill troca para "Ainda não achamos o celular. Confira a Depuração sem fio ou use “Inserir IP e porta”." (sem virar erro).
- **DESCOBERTO**: o topo vira o `HeroCard` azul "Celular encontrado" com `Encontramos {device} em {endpoint}.` e o botão primário vira **"Parear"** (quando só há serviço de pareamento) ou a conexão acontece sozinha quando já pareado (pula para CONECTADO).
- "Como instalar o app no celular" expande 3 passos com o passo a passo (habilitar Opções do desenvolvedor, instalar APK, ativar o app).
- Foco inicial: botão "Procurar celular" (ou "Parear", se DESCOBERTO).

### 1.2 PAREANDO (variante com erro inline)

```
┌────────────────────────────────────────────────────────┐
│ ◉ Scrcpy Wi-Fi                              [☀] [⚙]  │
├────────────────────────────────────────────────────────┤
│ ‹ Voltar                              Pareamento       │
│                                                        │
│  ┌──────────────────────────────────────────────────┐  │
│  │ ◐ Pareando…                                      │  │  HeroCard âmbar
│  │ Celular encontrado em 192.168.0.23:37215          │  │
│  └──────────────────────────────────────────────────┘  │
│                                                        │
│  Digite o código do celular                            │  h2 19/26
│                                                        │
│  No celular: Configurações › Sistema › Opções do       │
│  desenvolvedor › Depuração sem fio › Parear            │
│  dispositivo com código de pareamento.                 │
│                                                        │
│     ┌──┐ ┌──┐ ┌──┐   ┌──┐ ┌──┐ ┌──┐                   │
│     │ 1│ │ 2│ │ 3│   │ 4│ │ 5│ │ 6│                   │  CodeInput
│     └──┘ └──┘ └──┘   └──┘ └──┘ └──┘                   │  (foco na 4ª)
│     Código de 6 dígitos                               │
│                                                        │
│  O código aparece só enquanto a janela de pareamento   │
│  estiver aberta no celular.                            │
│                                                        │
│  ┌──────────────────────────────────────────────────┐  │
│  │              Parear e conectar                   │  │  Primary (ativo
│  └──────────────────────────────────────────────────┘  │  com 6 dígitos)
│  [ Cancelar ]                                          │
│                                                        │
│  ! Código inválido — confira os 6 números no celular.  │  role=alert
└────────────────────────────────────────────────────────┘
```

Comportamento:
- `host:porta` vem preenchido pelo serviço `_adb-tls-pairing._tcp` (mDNS). Se não houver serviço, mostrar campo de endpoint acima do código (mesmos validadores do modal).
- Enquanto `adb pair` roda: botão em `loading` ("Pareando…"), campos desabilitados. Após `PAIR_OK`: texto "Código aceito. Conectando ao celular…" e vai para CONECTADO/TRANSMITINDO.
- Erro de código: mensagem inline + foco de volta ao primeiro campo vazio; o valor digitado é mantido (não apagar) para correção.
- Código expirado (serviço sumiu ou `PAIR_FAIL expired`): vai para ERRO com `E_PAIR_EXPIRED` e ação "Parear" (reabre o fluxo).
- "Voltar"/"Cancelar" → DESCONECTADO. Esc equivale a Cancelar.

### 1.3 TRANSMITINDO

```
┌────────────────────────────────────────────────────────┐
│ ◉ Scrcpy Wi-Fi                              [☀] [⚙]  │
├────────────────────────────────────────────────────────┤
│  ┌──────────────────────────────────────────────────┐  │
│  │ ● Transmitindo                  Áudio do celular │  │  HeroCard verde
│  │ Espelhando em tempo real                         │  │
│  │ Vídeo e áudio estão chegando do celular.         │  │
│  │ Feche esta janela ou pare quando quiser.         │  │
│  └──────────────────────────────────────────────────┘  │
│                                                        │
│  ┌──────────────────────────────────────────────────┐  │
│  │ Pixel 8 · Android 15 (SDK 35)                    │  │  Cartão do aparelho
│  │ 192.168.0.23:41023                     [ Copiar ]│  │
│  └──────────────────────────────────────────────────┘  │
│                                                        │
│  ┌──────────────────────────────────────────────────┐  │
│  │              Parar espelhamento                  │  │  Primary
│  └──────────────────────────────────────────────────┘  │
│  [ Desconectar ]                                       │  Secondary
│                                                        │
│  ┌──────────────────────────────────────────────────┐  │
│  │ ✓ App companheiro instalado        [ Reinstalar ]│  │  cartão auxiliar
│  └──────────────────────────────────────────────────┘  │
│                                                        │
│  ▸ Registro (últimas 200 linhas)                       │  colapsável
│  ────────────────────────────────────────────────────  │
│  Versão 0.1.0 · scrcpy 5.1 · adb 37.0.4                │
└────────────────────────────────────────────────────────┘
```

Variação do cartão do aparelho antes de instalar o companheiro:
```
│  ┌──────────────────────────────────────────────────┐  │
│  │ App companheiro                                  │  │
│  │ Instale no celular para ele religar a depuração  │  │
│  │ sem fio sozinho depois de reiniciar.             │  │
│  │ [ Instalar app companheiro ]                     │  │
│  └──────────────────────────────────────────────────┘  │
```

**Variante RECONEXIONANDO** (substitui o HeroCard; o restante permanece, com "Parar" no lugar de "Parar espelhamento"):

```
│  ┌──────────────────────────────────────────────────┐  │
│  │ ◐ Reconectando…                                  │  │  HeroCard âmbar
│  │ A conexão caiu. Tentando de novo em 4s            │  │  (pulsar suave;
│  │ (tentativa 2 de 12).                             │  │   reduzido→estático)
│  │ [ Tentar agora ]                     [ Parar ]   │  │
│  └──────────────────────────────────────────────────┘  │
```

Comportamento:
- CONECTADO (autoStart desligado): mesmo layout com pill "Conectado", textos "Celular conectado" e botão primário "Iniciar espelhamento".
- Badge de áudio: "Áudio do celular" (playback/output) · "Som no celular + PC" (playback + dup) · "Só vídeo" (none/fallback).
- Registro expande um `LogPanel` (160 px, mono, scroll) com "Copiar diagnóstico". Estado aberto/fechado persiste em `ui.logOpen`.
- "Parar espelhamento" → CONECTADO (mantém vínculo). "Desconectar" → DESCONECTADO. Em RECONEXIONANDO, "Parar" → DESCONECTADO.

### 1.4 ERRO

```
┌────────────────────────────────────────────────────────┐
│ ◉ Scrcpy Wi-Fi                              [☀] [⚙]  │
├────────────────────────────────────────────────────────┤
│                                                        │
│                        ╱╲  (!)                         │  ilustração
│                       ╱  ╲                             │
│                                                        │
│  Algo saiu do caminho                                  │  h1 26/32
│                                                        │
│  O celular apareceu na rede, mas não aceitou a         │  detail do erro
│  conexão.                                              │
│                                                        │
│  ┌──────────────────────────────────────────────────┐  │
│  │ O que conferir                                   │  │  checklist
│  │ • A Depuração sem fio continua ligada?           │  │  (por código
│  │ • Celular e PC estão na mesma rede Wi-Fi?        │  │   de erro)
│  │ • O roteador não está com “isolamento de         │  │
│  │   clientes” ou rede de visitantes?               │  │
│  └──────────────────────────────────────────────────┘  │
│                                                        │
│  ┌──────────────────────────────────────────────────┐  │
│  │              Tentar novamente                    │  │  Primary
│  └──────────────────────────────────────────────────┘  │
│  [ Inserir IP e porta ]    [ Copiar diagnóstico ]     │  Secondary/Ghost
│                                                        │
│  ▸ Detalhes técnicos          Código: E_CONNECT_FAILED│  mono, recolhido
└────────────────────────────────────────────────────────┘
```

Comportamento:
- Título = "Algo saiu do caminho" (fixo); corpo = `error.detail`; checklist = `error.hint` + itens padrão por código; ações conforme `error.actions` (pode mostrar só "Tentar novamente" em erros fatais, ou só "Copiar diagnóstico" em `E_SCRCPY_MISSING`).
- "Copiar diagnóstico" copia texto sanitizado (versões, estado, últimas 200 linhas sem códigos/tokens) e mostra toast "Diagnóstico copiado!".
- Erros fatais (`E_ANDROID_OLD`, `E_SCRCPY_MISSING`, `E_ADB_MISSING`, `E_APK_MISSING`): "Tentar novamente" fica desabilitado/ausente; mostrar orientação específica.
- "Detalhes técnicos" expande: código interno, estado anterior, endpoint, hora.

### 1.5 Modal "Inserir IP e porta" (compacto)

```
┌────────────────────────────────────────────────────────┐
│              Inserir IP e porta                        │
│                                                        │
│  Digite o endereço que aparece no app do celular,      │
│  na seção “Endereço para o PC”.                        │
│                                                        │
│  IP                                                    │
│  ┌──────────────────────────────────────────────────┐  │
│  │ 192.168.0.23                                     │  │
│  └──────────────────────────────────────────────────┘  │
│  Porta                                                 │
│  ┌──────────────────────────────────────────────────┐  │
│  │ 41023                                            │  │
│  └──────────────────────────────────────────────────┘  │
│                                                        │
│  ┌──────────────────────────────────────────────────┐  │
│  │                     Conectar                     │  │
│  └──────────────────────────────────────────────────┘  │
│  [ Cancelar ]                                          │
└────────────────────────────────────────────────────────┘
```

Validação inline: IP inválido → "Digite um IP válido, como 192.168.0.23."; porta → "A porta precisa estar entre 1 e 65535." (foco no campo, `aria-describedby`).

### 1.6 Configurações (compacto)

```
┌────────────────────────────────────────────────────────┐
│ ‹ Voltar                     Configurações             │
│                                                        │
│  CONEXÃO                                                │
│  Iniciar espelhamento automaticamente          (●)     │
│  Reconectar automaticamente                     (●)     │
│                                                        │
│  ÁUDIO                                                  │
│  Fonte do áudio         [ Automático            ▾ ]    │
│  Manter o som no celular                        (○)    │  desabilitado se
│  Disponível com “Capturar reprodução” no Android 13+.  │  fonte ≠ playback
│  Codec de áudio         [ Automático            ▾ ]    │
│                                                        │
│  VÍDEO                                                  │
│  Tamanho máximo         [ 1024 px               ▾ ]    │
│  Taxa de bits           [ 8 Mbps                ▾ ]    │
│                                                        │
│  APARÊNCIA                                              │
│  Tema                   [ Sistema               ▾ ]    │
│                                                        │
│  SOBRE                                                  │
│  App 0.1.0 · scrcpy 5.1 · adb 37.0.4                   │
│  Electron 45.7.0                                       │
│                                                        │
│  [ Abrir pasta de logs ]                               │
└────────────────────────────────────────────────────────┘
```

Os seletores abrem um menu custom (lista de opções — **não** usar `<select multiple>` nativo; para opções únicas, um dropdown custom acessível ou radiogroup). Cada mudança salva na hora (`saveSettings`) e mostra toast discreto "Salvo".

---

## 2. Wide (≥1024 px)

### 2.1 TRANSMITINDO (wide)

```
┌──────────────────────────────────────────────────────────────────────────────────────────────┐
│ ◉ Scrcpy Wi-Fi                                                                    [☀] [⚙]   │
├────────────────────────────────────────────────────────────┬─────────────────────────────────┤
│  ┌──────────────────────────────────────────────────────┐  │  ┌───────────────────────────┐  │
│  │ ● Transmitindo                    Áudio do celular   │  │  │ Pixel 8 · Android 15      │  │
│  │ Espelhando em tempo real                             │  │  │ (SDK 35)                  │  │
│  │ Vídeo e áudio estão chegando do celular.             │  │  │ 192.168.0.23:41023        │  │
│  │ Feche esta janela ou pare quando quiser.             │  │  │ [ Copiar ]                │  │
│  └──────────────────────────────────────────────────────┘  │  └───────────────────────────┘  │
│                                                            │                                 │
│  ┌──────────────────────────────────────────────────────┐  │  ┌───────────────────────────┐  │
│  │ Pixel 8 · Android 15 (SDK 35)                        │  │  │ Registro              ▾   │  │
│  │ 192.168.0.23:41023                         [ Copiar ]│  │  │ 14:02:11 INFO Conectado   │  │
│  └──────────────────────────────────────────────────────┘  │  │ 14:02:11 INFO scrcpy ok   │  │
│                                                            │  │ 14:02:12 INFO Vídeo+áudio │  │
│  ┌──────────────────────────────────────────────────────┐  │  │ [ Copiar diagnóstico ]    │  │
│  │                Parar espelhamento                    │  │  └───────────────────────────┘  │
│  └──────────────────────────────────────────────────────┘  │                                 │
│  [ Desconectar ]                                           │  ┌───────────────────────────┐  │
│                                                            │  │ Configurações         ⚙   │  │
│  ┌──────────────────────────────────────────────────────┐  │  │ Áudio: automático         │  │
│  │ ✓ App companheiro instalado          [ Reinstalar ]  │  │  │ Tamanho: 1024 px          │  │
│  └──────────────────────────────────────────────────────┘  │  │ Reconectar: sim           │  │
│                                                            │  └───────────────────────────┘  │
└────────────────────────────────────────────────────────────┴─────────────────────────────────┘
```

Regras wide: coluna esquerda `420–440 px` (estado/ações), direita flexível (cartões do aparelho, registro, resumo de configurações); gap 24; conteúdo centralizado com máx. 1120. Em 1024–1199, a direita pode ficar abaixo se o usuário reduzir a janela (o layout reflui para 1 coluna em < 1024).

### 2.2 ERRO (wide)

```
┌──────────────────────────────────────────────────────────────────────────────────────────────┐
│ ◉ Scrcpy Wi-Fi                                                                    [☀] [⚙]   │
├────────────────────────────────────────────────────────────┬─────────────────────────────────┤
│                                                            │  ┌───────────────────────────┐  │
│  ╱╲  (!)                                                   │  │ O que conferir            │  │
│  Algo saiu do caminho                                      │  │ • Depuração sem fio ligada?│  │
│                                                            │  │ • Mesma rede Wi-Fi?       │  │
│  O celular apareceu na rede, mas não aceitou a conexão.    │  │ • Sem isolamento de       │  │
│                                                            │  │   clientes no roteador?   │  │
│  ┌──────────────────────────────────────────────────────┐  │  └───────────────────────────┘  │
│  │              Tentar novamente                        │  │                                 │
│  └──────────────────────────────────────────────────────┘  │  ┌───────────────────────────┐  │
│  [ Inserir IP e porta ]    [ Copiar diagnóstico ]          │  │ Detalhes técnicos         │  │
│                                                            │  │ Código: E_CONNECT_FAILED  │  │
│  ▸ Registro (últimas 200 linhas)                           │  │ 14:05:02 · 192.168.0.23   │  │
│                                                            │  └───────────────────────────┘  │
└────────────────────────────────────────────────────────────┴─────────────────────────────────┘
```

---

## 3. Matriz de estados × elementos (resumo para implementação)

| Estado | Hero/cor | Ação primária | Ação secundária | Extras |
|---|---|---|---|---|
| DESCONECTADO | neutro + "Procurando na rede…" | Procurar celular | Inserir IP e porta | StepList, "Como instalar" |
| DESCOBERTO | info "Celular encontrado" | Parear | Inserir IP e porta | endpoint em mono |
| PAREANDO | warning "Pareando…" | Parear e conectar (habilita com 6) | Cancelar | CodeInput, erro inline |
| CONECTADO | primary "Conectado" | Iniciar espelhamento | Desconectar | cartão do aparelho |
| TRANSMITINDO | success "Transmitindo" | Parar espelhamento | Desconectar | badge de áudio, companheiro, registro |
| RECONEXIONANDO | warning (pulsante) | Tentar agora | Parar | tentativa n/max, contagem |
| ERRO | danger | Tentar novamente | Inserir IP e porta / Copiar diagnóstico | checklist, detalhes |

Todas as telas: header 48 px, rodapé com versões, foco visível, textos da tabela `SPEC-tecnica.md` §3.8.

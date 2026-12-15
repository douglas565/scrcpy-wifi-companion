# Design system — Scrcpy Wi-Fi (desktop + Android)

> Fonte única dos tokens visuais dos dois apps. A SPEC (`SPEC-tecnica.md` §4) repete o essencial; em caso de divergência de valor, **este arquivo vence**. Wireframes: `desktop-wireframes.md` e `android-wireframes.md`.

## 1. Princípios

1. **Calma e clareza**: um estado por tela, uma ação primária por estado. O usuário sempre sabe o que está acontecendo e qual é o próximo passo.
2. **Convidativo, não infantil**: ilustrações leves, cor de marca teal, cantos arredondados, microtextos humanos em pt‑BR ("Vamos conectar seu celular"), sem jargão técnico na superfície (detalhes técnicos ficam recolhidos).
3. **Status nunca só por cor**: ícone + rótulo + cor.
4. **Português do Brasil de verdade**: "celular", "espelhar", "parear", "depuração sem fio", "Wi‑Fi", "endereço". Sem "device", "pair", "cast".
5. **Acessível por padrão**: contraste AA, foco visível, teclado, leitores de tela, movimento reduzido.
6. **Pequeno primeiro**: tudo funciona em 420×640 (desktop) e 360×640 dp (Android) sem cortes.

## 2. Tokens de cor

Implementação: CSS custom properties em `desktop/src/renderer/styles/tokens.css`, com `@media (prefers-color-scheme: dark)` para `system` e `[data-theme="light"|"dark"]` para o override manual. No Android: `res/values/colors.xml` (claro) e `res/values-night/colors.xml` (escuro), consumidos por um `Theme.Material3.DayNight.NoActionBar`.

| Token | Claro | Escuro | Onde usar |
|---|---|---|---|
| `bg` | `#F4F7FB` | `#0A1220` | fundo da janela/activity |
| `surface` | `#FFFFFF` | `#111C30` | cartões, modais, app bar |
| `surface-muted` | `#EDF2F9` | `#17253C` | campos, chips, painel de log, código |
| `border` | `#D6E0EC` | `#24344F` | borda 1 px de cartões/divisores |
| `border-strong` | `#B9C8DB` | `#33486B` | hover, botão secundário, foco de campo |
| `text` | `#101B2D` | `#E9EFF8` | títulos e corpo |
| `text-muted` | `#566579` | `#A6B6CC` | texto secundário |
| `text-subtle` | `#7A889C` | `#8294AD` | legendas, rodapé |
| `primary` | `#0E7C74` | `#45D6C7` | ação primária, estado conectado, switch ligado |
| `primary-hover` | `#0A665F` | `#6BE3D6` | hover |
| `primary-pressed` | `#084F4A` | `#2CB3A6` | pressed |
| `on-primary` | `#FFFFFF` | `#052622` | texto/ícone sobre `primary` |
| `primary-soft` | `#E3F4F2` | `#0F2F32` | fundo de chip/ícone de etapa |
| `accent` | `#2563EB` | `#7FB0FF` | link, anel de foco |
| `success` | `#127A52` | `#4CD68F` | transmitindo / ativo |
| `success-soft` | `#E4F6EC` | `#0F2E24` | fundo do hero ativo |
| `warning` | `#A45A05` | `#F2B24C` | pareando, reconectando, atenção |
| `warning-soft` | `#FDF1DC` | `#33260E` | fundo do hero atenção |
| `danger` | `#B3261E` | `#FF7B72` | erro |
| `danger-soft` | `#FCE8E6` | `#3A1615` | fundo do hero erro |
| `info` | `#1E5FBF` | `#8AB4F8` | descoberto / pareamento aberto |
| `info-soft` | `#E6EFFB` | `#13263F` | fundo do hero info |
| `focus` | `#2563EB` | `#8AB4F8` | anel de foco (2 px, offset 2 px) |
| `overlay` | `rgba(8,16,30,.45)` | `rgba(0,0,0,.6)` | fundo de modal |
| `shadow` | `0 1px 2px rgba(8,16,30,.08), 0 8px 24px rgba(8,16,30,.10)` | `0 1px 2px rgba(0,0,0,.4), 0 8px 24px rgba(0,0,0,.45)` | cartões elevados |

Contraste (verificado): `primary` claro sobre branco ≈ 5,1:1; `text-muted` sobre `surface` ≈ 5,9:1; `warning` sobre branco ≈ 5,3:1; `danger` sobre branco ≈ 6,3:1; `success` sobre branco ≈ 5,4:1. Escuro: `text` sobre `surface` > 12:1; `primary` escuro sobre `surface` > 8:1; `danger` escuro sobre `surface` ≈ 6,5:1. Se qualquer token mudar, revalidar AA (4,5:1 texto; 3:1 texto grande/ícones).

### 2.1 Mapa de estados → cores

| Estado (desktop) | Texto/ícone | Fundo suave | Ícone |
|---|---|---|---|
| DESCONECTADO | `text-muted` | `surface-muted` | círculo neutro |
| DESCOBERTO | `info` | `info-soft` | lupa/ondas |
| PAREANDO | `warning` | `warning-soft` | chave/6 pontinhos |
| CONECTADO | `primary` | `primary-soft` | elo/cabo |
| TRANSMITINDO | `success` | `success-soft` | play/onda |
| RECONEXIONANDO | `warning` | `warning-soft` | setas circulares |
| ERRO | `danger` | `danger-soft` | triângulo/! |

Android (hero): `active` → `success`/`success-soft`; `off` → `text-muted`/`surface-muted`; `no_permission` → `warning`/`warning-soft`; `no_wifi` → `warning`/`warning-soft`; `consent` → `warning`/`warning-soft`; `pairing` → `info`/`info-soft`.

## 3. Tipografia

| Token | Desktop | Android (Material 3) |
|---|---|---|
| display | 26 px / 32 px, 700 | `displaySmall` 28 sp |
| title | 19 px / 26 px, 650 | `headlineSmall` 22 sp |
| heading | 15 px / 22 px, 600 | `titleMedium` 16 sp |
| body | 14 px / 20 px, 400 | `bodyMedium` 14 sp |
| body-strong | 14 px / 20 px, 600 | `titleSmall` 14 sp |
| small | 12,5 px / 18 px, 400 | `bodySmall` 12 sp |
| micro | 11 px / 16 px, 600, `letter-spacing: .04em`, maiúsculas | `labelMedium` 12 sp (uppercase) |
| mono | 13 px / 20 px | `fontFamily: monospace` 13 sp |

Famílias desktop: UI `"Segoe UI Variable Text", "Segoe UI", "Noto Sans", system-ui, sans-serif`; títulos `"Segoe UI Variable Display", "Segoe UI", "Noto Sans", sans-serif`; mono `"Cascadia Mono", Consolas, "JetBrains Mono", ui-monospace, monospace`. Android: Roboto padrão do Material 3 (sem fonte customizada).

Regras: nunca menos de 12,5 px no desktop; títulos com `text-wrap: balance`; código/endpoint sempre em mono; números de código de pareamento em mono com `letter-spacing:.18em`.

## 4. Espaçamento, raio, elevação, movimento

- **Grid**: 4 px (desktop) / 4 dp (Android). Escala: 4, 8, 12, 16, 20, 24, 32, 40.
- **Padding de cartão**: 20 px (≥720 px) / 16 px (compacto). **Gutter lateral**: 16 px (compacto), 24 px (médio), 32 px (wide).
- **Raio**: `--r-sm` 8, `--r-md` 12, `--r-lg` 18, `--r-pill` 999.
- **Alturas**: botão primário 48 px (desktop) / 56 dp (Android); secundário 44 px / 48 dp; header 48 px (desktop) / 64 dp (Android app bar); campo de texto 44 px / 56 dp.
- **Movimento**: 160 ms `cubic-bezier(.2,0,0,1)` para hover/foco/expansão; spinner 900 ms linear; pulsar de status (RECONEXIONANDO) 1,6 s ease-in-out; transição de estado do hero 240 ms. `prefers-reduced-motion: reduce` → desliga pulsar e transições (spinner vira "…" estático).
- **Elevação**: cartões `shadow`; modal `shadow` + overlay; nada de sombra em botões.

## 5. Componentes

### Desktop

| Componente | Especificação |
|---|---|
| Header | 48 px; marca "◉ Scrcpy Wi-Fi" à esquerda (ícone 20 px + título 15 px/600); botões ícone 36×36 à direita: tema (sol/lua), configurações (engrenagem). `aria-label` em cada um. |
| StatusPill | Altura 28 px; bolinha 8 px + rótulo `small`/600; fundo `*-soft`, texto `*`; `role="status"` `aria-live="polite"`. |
| Card | `surface`, borda 1 px `border`, raio 18, padding 20/16, `shadow`. |
| HeroCard | Card com faixa/ícone colorido à esquerda, título `title` e corpo `body`; no estado TRANSMITINDO vira banner compacto. |
| PrimaryButton | 48 px, raio 12, `primary`/`on-primary`, 600; hover `primary-hover`; disabled 45% opacidade; loading com spinner 16 px + texto. Largura 100% em compacto. |
| SecondaryButton | 44 px, borda `border-strong`, fundo transparente, texto `text`; hover `surface-muted`. |
| GhostButton | 36 px, sem borda, texto `accent`; usado em "Copiar", "Reinstalar", "Copiar diagnóstico". |
| CodeInput | 6 caixas 44×52 (gap 8) com dígito `title` mono; OU campo único mono `letter-spacing:.3em` em < 480 px; foco na caixa atual com anel `focus`; colar 6 dígitos distribui; `inputmode="numeric"`, `maxlength=6`, `autocomplete="off"`. |
| EndpointRow | Linha `surface-muted`, raio 12, padding 12; texto mono 13 px com `overflow-wrap:anywhere`; botão Copiar 32×32 com ícone. |
| StepList | Itens com círculo 24 px `primary-soft` + número `primary` 12 px/700 + texto `body`. |
| Banner | Faixa `*-soft` com ícone 18 px, texto `body-strong`, até 2 ações (GhostButton). Variantes info/warning/danger/success. |
| LogPanel | Fundo `surface-muted`, raio 12, mono 12 px/18, altura 160 px, scroll vertical, quebra de linha; cabeçalho com título "Registro" e "Copiar diagnóstico". |
| Switch | Trilho 44×26, botão 20 px; ligado `primary`, desligado `border-strong`; label clicável; foco visível. |
| Modal | Overlay `overlay`; cartão `surface` raio 18, largura `min(360px, 100% - 24px)`, padding 20; título `title`; foco preso; Esc/Cancelar fecham; retorna foco ao gatilho. |
| Toast | Base inferior, `surface` invertida (`text`/`bg`), raio 12, padding 12 16, `role="status"`, 3 s. |
| Ilustração de estado | SVG inline 120–160 px de altura, traço 2 px, cores dos tokens; decorativa (`aria-hidden`). 4 variantes: desconectado, pareando, transmitindo, erro. |

### Android (Material 3)

| Componente | Especificação |
|---|---|
| Hero card | `MaterialCardView` raio 20 dp, fundo `*-soft`, ícone 28 dp + título `headlineSmall` + corpo `bodyMedium`; faz parte do `NestedScrollView`. |
| Cartões de seção | `MaterialCardView` raio 16 dp, `surface`, borda 1 dp `border`; título de seção em `micro` uppercase acima do cartão. |
| Botão primário | `MaterialButton` 56 dp, raio 14 dp, `primary`/`on-primary`. |
| Botão secundário | `OutlinedButton` 48 dp, borda `border-strong`. |
| Bloco de comando | Fundo `surface-muted`, raio 12 dp, mono 13 sp, `textIsSelectable`, botão "Copiar comando" ao lado/abaixo. |
| Switch | `MaterialSwitch` com título `bodyStrong` + descrição `bodySmall`; alvo de toque na linha inteira. |
| Linha de endereço | `surface-muted`, raio 12 dp, mono 15 sp selecionável, botão ícone copiar 48 dp. |
| Notificação | Canal `companion_status` (LOW), título "Scrcpy Wi-Fi ativo", texto por estado, ação "Desligar", toque abre `MainActivity`. |
| Snackbar | Para "Copiado", "Sem permissão…" (substitui Toast), duração curta. |

## 6. Microtextos e tom

- Voz ativa e direta: "O app encontra o aparelho sozinho" (não "O aparelho será descoberto automaticamente pelo aplicativo").
- Erro = causa + próximo passo, sem culpar o usuário: "O celular apareceu na rede, mas não aceitou a conexão. Veja se a Depuração sem fio continua ligada…".
- Use "você" com moderação; prefira frases sem sujeito ("Toque em…", "Confira…").
- Não use pontos de exclamação em erros; use no máximo 1 em sucesso.
- Termos fixos: `Depuração sem fio`, `Opções do desenvolvedor`, `Parear dispositivo com código de pareamento`, `App companheiro`, `Espelhando`, `Transmitindo`, `Reconectando`, `Endereço para o PC`.
- Placeholders de dados: `{model}`, `{release}`, `{sdk}`, `{endpoint}`, `{seconds}`, `{attempt}`, `{max}`, `{lastLine}`, `{app}`, `{scrcpy}`, `{adb}`, `{electron}`.

## 7. Responsividade — regras por faixa (desktop)

| Faixa | Largura | Layout |
|---|---|---|
| compact | 420–719 | 1 coluna; gutter 16; header só ícones se < 520; botões full-width; log recolhido; modal 100%−24 px |
| medium | 720–1023 | 1 coluna centralizada, máx. 640; gutter 24; log expandido opcional |
| wide | ≥1024 | grid 2 colunas `minmax(380px,440px) 1fr`, gap 24; máx. 1120 centralizado; direita = aparelho + registro/config |

Regras invioláveis: `min-width: 0` em filhos de grid/flex; `overflow-wrap:anywhere` em mono; sem largura fixa > 100%; scroll horizontal proibido; alturas mínimas em vez de fixas; texto nunca cortado com `text-overflow` sem `title`/tooltip; zoom 100–200% sem quebra.

Android: uma coluna; margins 16 dp; em `sw600dp` (tablet/landscape) duas colunas (hero+endereço | switch+atalhos+como funciona); `NestedScrollView`; suporta `fontScale` 1,3×.

## 8. Checklist de acessibilidade (rodar antes de fechar a F3/F2)

- [ ] Contraste AA em claro e escuro (texto 4,5:1; grandes/ícones 3:1).
- [ ] Foco visível (2 px, offset 2 px) em todos os interativos; nunca `outline:none` sem substituto.
- [ ] Ordem de Tab lógica; Esc fecha modal; Enter envia código quando completo; foco retorna ao gatilho.
- [ ] `aria-live="polite"` no status e no banner de reconexão; `role="alert"` nos erros; `aria-describedby` ligando campo e erro.
- [ ] Botões de ícone com `aria-label`/`contentDescription`; ilustrações decorativas ocultas.
- [ ] Não depender só de cor (ícone + texto).
- [ ] `prefers-reduced-motion` e `prefers-color-scheme` respeitados; tema manual.
- [ ] Endpoints e código em mono selecionável; botão Copiar com feedback "Copiado!".
- [ ] Android: alvos ≥48 dp, `TalkBack` anuncia estado, `fontScale` 1,3× sem corte, switch com rótulo.
- [ ] Textos 100% pt‑BR (revisão manual contra `strings.js`/`strings.xml`).

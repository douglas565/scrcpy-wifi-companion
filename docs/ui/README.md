# UI — índice e guia rápido

Documentos desta pasta:

| Arquivo | Conteúdo |
|---|---|
| `00-design-system.md` | Tokens (cores claro/escuro, tipografia, espaçamento, raio, sombra, movimento), componentes dos dois apps, tom de voz pt‑BR, regras de responsividade (janela mínima 420×640; Android 360 dp) e checklist de acessibilidade |
| `desktop-wireframes.md` | Wireframes ASCII do **Scrcpy Wi-Fi Companion** (Windows) nos estados Desconectado, Pareando, Transmitindo (+ Reconectando), Erro; modal "Inserir IP e porta"; Configurações; variações compacto (420 px) e wide (≥1024 px) |
| `android-wireframes.md` | Wireframes ASCII do **APK Scrcpy Wi-Fi** nos estados Desconectado (sem permissão), Pareando (pareamento aberto), Transmitindo (depuração ativa) e Erro (consentimento pendente / sem Wi‑Fi), além da notificação |

Resumo do que o coder deve seguir:

1. **Cores**: usar os tokens de `00-design-system.md` §2 (variáveis CSS no desktop; `colors.xml` + `values-night` no Android). Estado nunca só por cor — sempre ícone + rótulo.
2. **Tipografia/espaços**: §3 e §4 do design system; grid de 4; raio 8/12/18; botão primário 48 px (56 dp no Android).
3. **Textos**: os textos exatos estão na `SPEC-tecnica.md` §3.8 (desktop) e §5.3 (Android). Não reescrever tom; placeholders `{model}`, `{endpoint}`, etc. são interpolados pelo `strings.js`/`strings.xml`.
4. **Responsividade desktop**: mínimo 420×640 sem scroll horizontal; compacto 420–719, médio 720–1023, wide ≥1024 (grid 2 colunas). Checklist em `SPEC §4.5`.
5. **Acessibilidade**: contraste AA, foco visível, teclado, `aria-live`, alvos ≥48 dp no Android; checklist em `SPEC §4.6` e no design system §8.
6. **pt‑BR**: "celular", "espelhar", "parear", "Depuração sem fio", "App companheiro". Nada de "device/pair/cast".

Origem: entregáveis da F0 do projeto `scrcpy-wifi-companion` (gate `20261215-1022-0b4783`). No repo, esta pasta vai para `docs/ui/` e os arquivos irmãos para `docs/` (`docs/adr/ADR-0001-arquitetura.md`, `docs/SPEC-tecnica.md`, `docs/SPIKE-adb-wifi.md`).

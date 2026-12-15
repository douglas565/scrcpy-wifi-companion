'use strict';

/**
 * Dicionário pt-BR da UI (SPEC §3.8).
 * Interpolação simples: {chave} → valor.
 */
const STATES_UI = Object.freeze({
  DESCONECTADO: Object.freeze({
    title: 'Vamos conectar seu celular',
    body: 'Deixe o celular e o PC na mesma rede Wi-Fi. Toque em “Procurar celular” para o app encontrar o aparelho e iniciar o espelhamento com vídeo e áudio.',
    status: 'Desconectado · toque em “Procurar celular”',
    primary: 'Procurar celular',
    secondary: 'Inserir IP e porta',
    step1: 'Ligue a Depuração sem fio no celular',
    step2: 'Instale o app Scrcpy Wi-Fi no celular (só na primeira vez)',
    step3: 'Toque em “Procurar celular” — o resto é com a gente',
    discovery: 'Toque em “Procurar celular” para começar.',
    discoveryTimeout:
      'Ainda não achamos o celular. Confira a Depuração sem fio ou use “Inserir IP e porta”.',
  }),
  DESCOBERTO: Object.freeze({
    title: 'Celular encontrado',
    body: 'Encontramos {device} em {endpoint}. Toque em “Parear” para digitar o código de 6 números que aparece no celular.',
    status: 'Celular encontrado na rede',
    primary: 'Parear',
    secondary: 'Inserir IP e porta',
  }),
  PAREANDO: Object.freeze({
    title: 'Digite o código do celular',
    body: 'No celular, abra Configurações → Sistema → Opções do desenvolvedor → Depuração sem fio → Parear dispositivo com código de pareamento. Digite os 6 números abaixo.',
    status: 'Pareando…',
    field: 'Código de 6 dígitos',
    helper: 'O código aparece só enquanto a janela de pareamento estiver aberta no celular.',
    primary: 'Parear e conectar',
    secondary: 'Cancelar',
    connecting: 'Código aceito. Conectando ao celular…',
  }),
  CONECTADO: Object.freeze({
    title: 'Celular conectado',
    body: 'Tudo pronto. {model} · Android {release} ({sdk}) · {endpoint}',
    status: 'Conectado',
    primary: 'Iniciar espelhamento',
    secondary: 'Desconectar',
  }),
  TRANSMITINDO: Object.freeze({
    title: 'Espelhando em tempo real',
    body: 'Vídeo e áudio estão chegando do celular. Feche esta janela ou pare quando quiser.',
    status: 'Transmitindo',
    badge: Object.freeze({
      playback: 'Áudio do celular',
      output: 'Áudio do celular',
      playbackDup: 'Som no celular + PC',
      none: 'Só vídeo',
    }),
    primary: 'Parar espelhamento',
    secondary: 'Desconectar',
  }),
  RECONEXIONANDO: Object.freeze({
    title: 'Reconectando…',
    body: 'A conexão caiu. Tentando de novo em {seconds}s (tentativa {attempt} de {max}).',
    bodyFirst: 'Conectando ao celular… (tentativa {attempt} de {max})',
    status: 'Reconectando…',
    primary: 'Tentar agora',
    secondary: 'Parar',
  }),
  ERRO: Object.freeze({
    title: 'Algo saiu do caminho',
    body: '{detail}',
    primary: 'Tentar novamente',
    secondary: 'Inserir IP e porta',
    tertiary: 'Copiar diagnóstico',
  }),
});

const AUX = Object.freeze({
  manual: Object.freeze({
    title: 'Inserir IP e porta',
    body: 'Digite o endereço que aparece no app do celular, na seção “Endereço para o PC”.',
    ipLabel: 'IP',
    ipPlaceholder: '192.168.0.23',
    portLabel: 'Porta',
    portPlaceholder: '41023',
    connect: 'Conectar',
    cancel: 'Cancelar',
    errorIp: 'Digite um IP válido, como 192.168.0.23.',
    errorPort: 'A porta precisa estar entre 1 e 65535.',
  }),
  pairing: Object.freeze({
    errorCode: 'Código inválido — confira os 6 números no celular.',
    errorExpired: 'O pareamento expirou. Abra de novo “Parear dispositivo com código” no celular.',
    title: 'Pareamento',
    back: 'Voltar',
  }),
  companion: Object.freeze({
    title: 'App companheiro',
    notInstalled: 'Instale no celular para ele religar a depuração sem fio sozinho depois de reiniciar.',
    install: 'Instalar app companheiro',
    installing: 'Instalando o app…',
    granting: 'Concedendo a permissão…',
    verifying: 'Verificando…',
    success:
      'App instalado e permissão concedida. Abra o Scrcpy Wi-Fi no celular e ligue “Religar após reiniciar”.',
    installed: 'App companheiro instalado e com permissão.',
    reinstall: 'Reinstalar',
  }),
  settings: Object.freeze({
    title: 'Configurações',
    connection: 'Conexão',
    autoStart: 'Iniciar espelhamento automaticamente',
    autoReconnect: 'Reconectar automaticamente',
    audio: 'Áudio',
    audioSource: 'Fonte do áudio',
    audioSourceOptions: Object.freeze({
      auto: 'Automático',
      playback: 'Capturar reprodução (Android 13+)',
      output: 'Saída do celular (Android 11+)',
      none: 'Sem áudio',
    }),
    keepAudio: 'Manter o som no celular',
    keepAudioHint: 'Disponível com “Capturar reprodução” no Android 13+.',
    codec: 'Codec de áudio',
    codecOptions: Object.freeze({ auto: 'Automático', opus: 'Opus', aac: 'AAC' }),
    video: 'Vídeo',
    maxSize: 'Tamanho máximo',
    maxSizeOptions: Object.freeze({ 0: 'Original', 1280: '1280 px', 1024: '1024 px', 800: '800 px' }),
    bitRate: 'Taxa de bits',
    bitRateOptions: Object.freeze({ '12M': '12 Mbps', '8M': '8 Mbps', '4M': '4 Mbps' }),
    appearance: 'Aparência',
    theme: 'Tema',
    themeOptions: Object.freeze({ system: 'Sistema', light: 'Claro', dark: 'Escuro' }),
    about: 'Sobre',
    versions: 'App {app} · scrcpy {scrcpy} · adb {adb} · Electron {electron}',
    openLogs: 'Abrir pasta de logs',
  }),
  warnings: Object.freeze({
    audioFallback: 'Não foi possível capturar o áudio; seguindo só com vídeo.',
    androidOld: 'Este celular precisa do Android 11 ou mais novo para depuração sem fio.',
    pairRequired: 'Este computador ainda não está pareado com o celular.',
  }),
  logs: Object.freeze({
    title: 'Registro',
    empty: 'Nada por aqui ainda. Os eventos da conexão aparecem aqui.',
  }),
  footer: 'Versão {app} · scrcpy {scrcpy} · adb {adb}',
  copy: 'Copiar',
  copied: 'Copiado!',
  themeToggle: 'Alternar tema',
  settingsToggle: 'Configurações',
  saved: 'Salvo',
  diagnosticsCopied: 'Diagnóstico copiado!',
});

/** Interpola {chave} com os valores de vars; ausente mantém o placeholder. */
function interpolate(template, vars) {
  if (typeof template !== 'string') return '';
  if (!vars || typeof vars !== 'object') return template;
  return template.replace(/\{(\w+)\}/g, (m, key) =>
    Object.prototype.hasOwnProperty.call(vars, key) && vars[key] !== undefined && vars[key] !== null
      ? String(vars[key])
      : m,
  );
}

function stateText(state, field, vars) {
  const entry = STATES_UI[state];
  const raw = entry && entry[field] !== undefined ? entry[field] : '';
  return interpolate(raw, vars);
}

module.exports = { STATES_UI, AUX, interpolate, stateText };

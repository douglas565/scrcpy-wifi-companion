'use strict';

/**
 * Catálogo de erros (SPEC §3.9).
 * ERRORS[code] = { code, title, detail, hint?, fatal, actions: [] }
 */
const ERRORS = Object.freeze({
  E_ADB_MISSING: {
    code: 'E_ADB_MISSING',
    title: 'O componente ADB não foi encontrado',
    detail: 'A instalação não tem o adb.exe. Reinstale o Scrcpy Wi-Fi Companion.',
    fatal: true,
    actions: ['OPEN_LOGS'],
  },
  E_ADB_START: {
    code: 'E_ADB_START',
    title: 'Não foi possível iniciar o ADB',
    detail: 'O adb.exe não respondeu. Feche outros programas que usam ADB e tente de novo.',
    fatal: false,
    actions: ['RETRY'],
  },
  E_ADB_PORT: {
    code: 'E_ADB_PORT',
    title: 'As portas do ADB estão ocupadas',
    detail: 'As portas 5038–5040 já estão em uso neste computador.',
    hint: 'Feche outros programas de ADB e tente novamente.',
    fatal: false,
    actions: ['RETRY'],
  },
  E_MDNS_DISABLED: {
    code: 'E_MDNS_DISABLED',
    title: 'A descoberta na rede está desativada',
    detail: 'O ADB não conseguiu iniciar a descoberta mDNS (UDP 5353).',
    hint: 'Permita o adb.exe no Firewall do Windows em redes privadas e tente de novo.',
    fatal: false,
    actions: ['RETRY'],
  },
  E_PAIR_CODE: {
    code: 'E_PAIR_CODE',
    title: 'Código inválido',
    detail: 'Use os 6 números exibidos no celular.',
    fatal: false,
    actions: [],
  },
  E_PAIR_FAILED: {
    code: 'E_PAIR_FAILED',
    title: 'Não foi possível parear',
    detail: 'O celular recusou o pareamento depois de 3 tentativas.',
    hint: 'Confira o código e tente de novo.',
    fatal: false,
    actions: ['RETRY'],
  },
  E_PAIR_EXPIRED: {
    code: 'E_PAIR_EXPIRED',
    title: 'O pareamento expirou',
    detail: 'A janela de pareamento do celular foi fechada ou o código mudou.',
    hint: 'Abra de novo “Parear dispositivo com código” no celular.',
    fatal: false,
    actions: ['PAIR'],
  },
  E_CONNECT_FAILED: {
    code: 'E_CONNECT_FAILED',
    title: 'O celular não aceitou a conexão',
    detail: 'O celular apareceu na rede, mas não aceitou a conexão.',
    hint: 'Veja se a Depuração sem fio continua ligada e se o celular está na mesma rede Wi-Fi.',
    fatal: false,
    actions: ['RETRY', 'MANUAL_ENDPOINT'],
  },
  E_UNAUTHORIZED: {
    code: 'E_UNAUTHORIZED',
    title: 'O celular não reconhece este computador',
    detail: 'A conexão chegou ao celular, mas ele pediu pareamento.',
    hint: 'Pareie com o código de 6 números.',
    fatal: false,
    actions: ['PAIR'],
  },
  E_ANDROID_OLD: {
    code: 'E_ANDROID_OLD',
    title: 'Android antigo demais',
    detail: 'Este celular precisa do Android 11 ou mais novo para depuração sem fio.',
    hint: 'Atualize o Android ou use o cabo USB.',
    fatal: true,
    actions: [],
  },
  E_DEVICE_BUSY: {
    code: 'E_DEVICE_BUSY',
    title: 'Mais de um celular na rede',
    detail: 'Encontramos vários celulares conectados.',
    hint: 'Desconecte os outros ou escolha o aparelho na lista.',
    fatal: false,
    actions: ['RETRY'],
  },
  E_SCRCPY_MISSING: {
    code: 'E_SCRCPY_MISSING',
    title: 'O scrcpy não foi encontrado',
    detail: 'A instalação está incompleta (scrcpy.exe ausente).',
    hint: 'Reinstale o Scrcpy Wi-Fi Companion.',
    fatal: true,
    actions: ['OPEN_LOGS'],
  },
  E_SCRCPY_EXIT: {
    code: 'E_SCRCPY_EXIT',
    title: 'O espelhamento fechou inesperadamente',
    detail: 'O scrcpy encerrou com erro: {lastLine}',
    hint: 'Confira se o celular continua desbloqueado e na rede.',
    fatal: false,
    actions: ['RETRY', 'MANUAL_ENDPOINT'],
  },
  E_LINK_LOST: {
    code: 'E_LINK_LOST',
    title: 'Não foi possível reconectar',
    detail: 'Tentamos {max} vezes sem sucesso.',
    hint: 'Confira a rede Wi-Fi e a Depuração sem fio; depois toque em “Tentar novamente”.',
    fatal: false,
    actions: ['RETRY', 'MANUAL_ENDPOINT'],
  },
  E_TIMEOUT: {
    code: 'E_TIMEOUT',
    title: 'O tempo esgotou',
    detail: 'O celular não respondeu a tempo.',
    hint: 'Tente de novo.',
    fatal: false,
    actions: ['RETRY'],
  },
  E_APK_MISSING: {
    code: 'E_APK_MISSING',
    title: 'O app companheiro não está nesta versão',
    detail: 'O arquivo companion.apk não foi encontrado na instalação.',
    fatal: true,
    actions: ['OPEN_LOGS'],
  },
  E_INSTALL_FAILED: {
    code: 'E_INSTALL_FAILED',
    title: 'Não foi possível instalar o app companheiro',
    detail: 'O Android recusou a instalação: {lastLine}',
    hint: 'Veja se há espaço no celular e se a Depuração sem fio está ligada.',
    fatal: false,
    actions: ['RETRY'],
  },
  E_GRANT_FAILED: {
    code: 'E_GRANT_FAILED',
    title: 'A permissão do app companheiro não foi concedida',
    detail: 'O comando pm grant não teve efeito.',
    hint: 'Rode o comando manualmente (aparece no app do celular).',
    fatal: false,
    actions: ['RETRY'],
  },
  E_BAD_REQUEST: {
    code: 'E_BAD_REQUEST',
    title: 'Pedido inválido',
    detail: 'Os dados enviados não são válidos.',
    fatal: false,
    actions: [],
  },
});

function getError(code) {
  return ERRORS[code] || ERRORS.E_BAD_REQUEST;
}

module.exports = { ERRORS, getError };

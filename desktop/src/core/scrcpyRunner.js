'use strict';

const { EventEmitter } = require('node:events');

// F3 (SPEC §3.3 / ADR §8): seleção de áudio, args do scrcpy, classificação de falhas e ScrcpyRunner.
class ScrcpyRunner extends EventEmitter {
  constructor() {
    super();
    throw new Error('ScrcpyRunner: implementação prevista para a F3');
  }
}

module.exports = {
  ScrcpyRunner,
  selectAudioArgs() {
    throw new Error('scrcpyRunner.selectAudioArgs: implementação prevista para a F3');
  },
  buildScrcpyArgs() {
    throw new Error('scrcpyRunner.buildScrcpyArgs: implementação prevista para a F3');
  },
  classifyScrcpyFailure() {
    throw new Error('scrcpyRunner.classifyScrcpyFailure: implementação prevista para a F3');
  },
};

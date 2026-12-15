'use strict';

// F3 (SPEC §3.3): validação de código/endpoint/host/porta e pairAndConnect.
module.exports = {
  isValidPairCode: (code) => /^\d{6}$/.test(String(code ?? '')),
  isValidEndpoint() {
    throw new Error('pairing.isValidEndpoint: implementação prevista para a F3');
  },
  isValidHost() {
    throw new Error('pairing.isValidHost: implementação prevista para a F3');
  },
  isValidPort() {
    throw new Error('pairing.isValidPort: implementação prevista para a F3');
  },
  pairAndConnect() {
    throw new Error('pairing.pairAndConnect: implementação prevista para a F3');
  },
};

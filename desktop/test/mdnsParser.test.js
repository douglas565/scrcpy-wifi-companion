'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { parseMdnsServices, pickServices } = require('../src/core/mdnsParser');

const fixture = fs.readFileSync(path.join(__dirname, 'fixtures', 'mdns.txt'), 'utf8');

test('fixture real: 3 serviços com tipos corretos', () => {
  const services = parseMdnsServices(fixture);
  assert.equal(services.length, 3);
  const byType = Object.fromEntries(services.map((s) => [s.type, s]));
  assert.deepEqual(
    { name: byType.legacy.name, host: byType.legacy.host, port: byType.legacy.port },
    { name: 'adb-14141FDF600081', host: '192.168.86.38', port: 5555 },
  );
  assert.deepEqual(
    { name: byType.pairing.name, host: byType.pairing.host, port: byType.pairing.port },
    { name: 'adb-14141FDF600081-QXjCrW', host: '192.168.86.38', port: 33861 },
  );
  assert.deepEqual(
    { name: byType.connect.name, host: byType.connect.host, port: byType.connect.port },
    { name: 'adb-14141FDF600081-TnSdi9', host: '192.168.86.38', port: 33015 },
  );
  assert.equal(byType.connect.raw.trim(), 'adb-14141FDF600081-TnSdi9  _adb-tls-connect._tcp  192.168.86.38:33015');
});

test('tipo com ponto final (_adb-tls-connect._tcp.)', () => {
  const out = parseMdnsServices('List of discovered mdns services\nx1 _adb-tls-connect._tcp. 10.0.0.5:4444\n');
  assert.equal(out.length, 1);
  assert.equal(out[0].type, 'connect');
  assert.equal(out[0].port, 4444);
});

test('tabs e múltiplos espaços', () => {
  const out = parseMdnsServices('adb-A\t\t_adb-tls-pairing._tcp\t   192.168.0.23:37215');
  assert.equal(out.length, 1);
  assert.equal(out[0].type, 'pairing');
  assert.equal(out[0].host, '192.168.0.23');
  assert.equal(out[0].port, 37215);
});

test('cabeçalho vazio → []', () => {
  assert.deepEqual(parseMdnsServices('List of discovered mdns services\n'), []);
  assert.deepEqual(parseMdnsServices(''), []);
  assert.deepEqual(parseMdnsServices('List of discovered mdns services'), []);
});

test('linhas inválidas são ignoradas (sem porta, porta 99999, host vazio, porta não numérica, IPv6)', () => {
  const input = [
    'List of discovered mdns services',
    'sem-porta _adb-tls-connect._tcp 192.168.0.23',
    'porta-alta _adb-tls-connect._tcp 192.168.0.23:99999',
    'host-vazio _adb-tls-connect._tcp :5555',
    'porta-texto _adb-tls-connect._tcp 192.168.0.23:abc',
    'ipv6 _adb-tls-connect._tcp [fe80::1]:5555',
    'octeto _adb-tls-connect._tcp 300.1.1.1:5555',
    'tipo-desconhecido adb-123._tcp 192.168.0.23:5555',
  ].join('\n');
  assert.deepEqual(parseMdnsServices(input), []);
});

test('duplicado do mesmo tipo mantém o último válido', () => {
  const input = [
    'primeiro _adb-tls-connect._tcp 192.168.0.23:1111',
    'invalido _adb-tls-connect._tcp 192.168.0.23:99999',
    'segundo _adb-tls-connect._tcp 192.168.0.24:2222',
  ].join('\n');
  const out = parseMdnsServices(input);
  assert.equal(out.length, 1);
  assert.equal(out[0].name, 'segundo');
  assert.equal(out[0].port, 2222);
});

test('pickServices escolhe por tipo e prefere lastHost', () => {
  // O parser deduplica por tipo (mantém o último); pickServices também aceita
  // uma lista acumulada com mais de um host do mesmo tipo e prefere lastHost.
  const services = [
    { name: 'a', type: 'connect', host: '192.168.0.10', port: 1111 },
    { name: 'b', type: 'connect', host: '192.168.0.20', port: 2222 },
    { name: 'c', type: 'pairing', host: '192.168.0.20', port: 3333 },
  ];
  const picked = pickServices(services, '192.168.0.10');
  assert.equal(picked.connect.name, 'a');
  assert.equal(picked.pairing.name, 'c');
  assert.equal(picked.legacy, null);

  const latest = pickServices(services, '192.168.0.99');
  assert.equal(latest.connect.name, 'b');

  const noHint = pickServices(services);
  assert.equal(noHint.connect.name, 'b');
  assert.equal(pickServices([]).connect, null);
});

test('nunca lança com entrada arbitrária', () => {
  const junk = [undefined, null, '', '   ', '\n\n\n', 'x y z w', '_adb._tcp', 123, {}, 'List of discovered mdns services\r\n\x00\x01'];
  for (const v of junk) {
    assert.doesNotThrow(() => parseMdnsServices(v));
  }
  assert.doesNotThrow(() => pickServices(null));
  assert.doesNotThrow(() => pickServices([null, 1, 'x', {}], 'h'));
});

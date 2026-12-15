'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { parseDevices, findTargetSerial, hasAmbiguousDevices } = require('../src/core/devicesParser');

const fixture = fs.readFileSync(path.join(__dirname, 'fixtures', 'devices.txt'), 'utf8');

test('devicesParser: fixture real com device e campos -l', () => {
  const devs = parseDevices(fixture);
  assert.equal(devs.length, 1);
  assert.equal(devs[0].serial, 'adb-14141FDF600081-TnSdi9._adb-tls-connect._tcp');
  assert.equal(devs[0].state, 'device');
  assert.equal(devs[0].model, 'Pixel_8');
  assert.equal(devs[0].product, 'shiba');
  assert.equal(devs[0].device, 'shiba');
  assert.equal(devs[0].transportId, '2');
});

test('devicesParser: estados offline, unauthorized, no permissions, authorizing e other', () => {
  const out = parseDevices([
    'List of devices attached',
    '192.168.0.23:41023\toffline',
    '192.168.0.24:41024\tunauthorized',
    'ABC123\tno permissions (user in plugdev group) usb:1-1',
    'XYZ\tboat',
    'SER3\tauthorizing',
    '',
  ].join('\n'));
  assert.deepEqual(out.map((d) => d.state), ['offline', 'unauthorized', 'no_permissions', 'other', 'authorizing']);
  assert.equal(out[2].serial, 'ABC123');
});

test('devicesParser: ignora ruído de daemon, linhas vazias e adb:', () => {
  const out = parseDevices([
    '* daemon not running; starting now at tcp:5038',
    '* daemon started successfully',
    'adb: failed to check server version: protocol fault',
    'List of devices attached',
    '',
  ].join('\n'));
  assert.deepEqual(out, []);
});

test('devicesParser: entrada inválida nunca lança', () => {
  assert.deepEqual(parseDevices(''), []);
  assert.deepEqual(parseDevices(null), []);
  assert.deepEqual(parseDevices(undefined), []);
  assert.deepEqual(parseDevices('List of devices attached\nsingle-token'), []);
});

test('devicesParser: findTargetSerial casa nome mDNS com e sem ponto e por ip:porta', () => {
  const devs = parseDevices([
    'adb-14141FDF600081-TnSdi9._adb-tls-connect._tcp device model:Pixel_8',
    '192.168.0.23:41023 device model:Outro',
  ].join('\n'));
  assert.equal(findTargetSerial(devs, { name: 'adb-14141FDF600081-TnSdi9', host: 'x', port: 123 }), 'adb-14141FDF600081-TnSdi9._adb-tls-connect._tcp');
  assert.equal(findTargetSerial(devs, { name: 'inexistente', host: 'x', port: 123 }), null);
  assert.equal(findTargetSerial(devs, { name: 'inexistente', host: '192.168.0.23', port: 41023 }), '192.168.0.23:41023');
});

test('devicesParser: findTargetSerial com único device cai no fallback; ambíguo → null', () => {
  const one = parseDevices('abc device');
  assert.equal(findTargetSerial(one, null), 'abc');
  const two = parseDevices('abc device\ndef device');
  assert.equal(findTargetSerial(two, null), null);
  assert.equal(findTargetSerial(two, { name: 'abc', host: '', port: 0 }), 'abc');
  assert.equal(findTargetSerial([], null), null);
  assert.equal(findTargetSerial(null, null), null);
});

test('devicesParser: hasAmbiguousDevices', () => {
  const one = parseDevices('abc device');
  const two = parseDevices('abc device\ndef device\nghi offline');
  assert.equal(hasAmbiguousDevices(one), false);
  assert.equal(hasAmbiguousDevices(two), true);
  assert.equal(hasAmbiguousDevices(two, { name: 'abc', host: '', port: 0 }), false);
  assert.equal(hasAmbiguousDevices([], null), false);
  assert.equal(hasAmbiguousDevices(null, null), false);
});

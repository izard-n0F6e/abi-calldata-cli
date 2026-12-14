import test from 'node:test';
import assert from 'node:assert/strict';
import { AbiError, encodeFunction } from '../src/abi.ts';

const abi = [
  { type: 'function', name: 'ping', inputs: [], outputs: [] },
  { type: 'function', name: 'setFlag', inputs: [{ type: 'bool' }], outputs: [] },
];

test('rejects unsupported tuple inputs', () => {
  assert.throws(() => encodeFunction([{ type: 'function', name: 'x', inputs: [{ type: 'tuple' }] }], 'x', ['1']), AbiError);
});

test('rejects malformed bool', () => {
  assert.throws(() => encodeFunction(abi, 'setFlag', ['yes']), AbiError);
});

test('accepts no-argument functions', () => {
  const out = encodeFunction(abi, 'ping', []);
  assert.match(out, /^0x[0-9a-f]{8}$/);
});

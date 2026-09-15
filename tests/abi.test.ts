import test from 'node:test';
import assert from 'node:assert/strict';
import { AbiError, encodeFunction } from '../src/abi.ts';

const erc20 = [
  {
    type: 'function',
    name: 'transfer',
    inputs: [
      { name: 'to', type: 'address' },
      { name: 'amount', type: 'uint256' },
    ],
    outputs: [{ type: 'bool' }],
  },
  {
    type: 'function',
    name: 'setName',
    inputs: [{ name: 'name', type: 'string' }],
    outputs: [],
  },
];

test('encodes transfer selector and words', () => {
  const out = encodeFunction(erc20, 'transfer', ['0x000000000000000000000000000000000000dEaD', '100']);
  assert.equal(out.slice(0, 10), '0xa9059cbb');
  assert.equal(out.slice(10, 74), '000000000000000000000000000000000000000000000000000000000000dead');
  assert.equal(out.slice(74), '0000000000000000000000000000000000000000000000000000000000000064');
});

test('encodes dynamic string with offset', () => {
  const out = encodeFunction(erc20, 'setName', ['audit']);
  assert.equal(out.slice(10, 74), '0000000000000000000000000000000000000000000000000000000000000020');
  assert.equal(out.slice(74, 138), '0000000000000000000000000000000000000000000000000000000000000005');
  assert.equal(out.slice(138, 202), '6175646974000000000000000000000000000000000000000000000000000000');
});

test('rejects bad bool and wrong arity', () => {
  assert.throws(() => encodeFunction(erc20, 'transfer', ['0x0', '1']), AbiError);
  assert.throws(() => encodeFunction(erc20, 'transfer', ['0x000000000000000000000000000000000000dEaD']), AbiError);
});

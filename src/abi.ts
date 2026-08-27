const MASK_64 = (1n << 64n) - 1n;
const ROUND_CONSTANTS = [
  0x0000000000000001n,
  0x0000000000008082n,
  0x800000000000808an,
  0x8000000080008000n,
  0x000000000000808bn,
  0x0000000080000001n,
  0x8000000080008081n,
  0x8000000000008009n,
  0x000000000000008an,
  0x0000000000000088n,
  0x0000000080008009n,
  0x000000008000000an,
  0x000000008000808bn,
  0x800000000000008bn,
  0x8000000000008089n,
  0x8000000000008003n,
  0x8000000000008002n,
  0x8000000000000080n,
  0x000000000000800an,
  0x800000008000000an,
  0x8000000080008081n,
  0x8000000000008080n,
  0x0000000080000001n,
  0x8000000080008008n,
];
const ROTATIONS = [
  0, 1, 62, 28, 27,
  36, 44, 6, 55, 20,
  3, 10, 43, 25, 39,
  41, 45, 15, 21, 8,
  18, 2, 61, 56, 14,
];

export class AbiError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'AbiError';
  }
}

type AbiInput = { name?: string; type: string };
export type AbiFunction = { type?: string; name: string; inputs?: AbiInput[] };

function rotateLeft(value: bigint, shift: bigint): bigint {
  if (shift === 0n) return value & MASK_64;
  return ((value << shift) | (value >> (64n - shift))) & MASK_64;
}

function keccakF(state: bigint[]): void {
  for (let round = 0; round < 24; round += 1) {
    const c: bigint[] = Array(5).fill(0n);
    for (let x = 0; x < 5; x += 1) {
      c[x] = state[x] ^ state[x + 5] ^ state[x + 10] ^ state[x + 15] ^ state[x + 20];
    }
    const d: bigint[] = Array(5).fill(0n);
    for (let x = 0; x < 5; x += 1) {
      d[x] = c[(x + 4) % 5] ^ rotateLeft(c[(x + 1) % 5], 1n);
    }
    for (let y = 0; y < 5; y += 1) {
      for (let x = 0; x < 5; x += 1) {
        state[x + 5 * y] ^= d[x];
      }
    }
    const b: bigint[] = Array(25).fill(0n);
    for (let y = 0; y < 5; y += 1) {
      for (let x = 0; x < 5; x += 1) {
        const index = x + 5 * y;
        const targetX = y;
        const targetY = (2 * x + 3 * y) % 5;
        b[targetX + 5 * targetY] = rotateLeft(state[index], BigInt(ROTATIONS[index]));
      }
    }
    for (let y = 0; y < 5; y += 1) {
      for (let x = 0; x < 5; x += 1) {
        const index = x + 5 * y;
        state[index] = b[index] ^ ((~b[(x + 1) % 5 + 5 * y] & MASK_64) & b[(x + 2) % 5 + 5 * y]);
      }
    }
    state[0] ^= ROUND_CONSTANTS[round];
  }
}

export function keccak256(input: string): string {
  const bytes = new TextEncoder().encode(input);
  const rate = 136;
  const paddedLength = Math.ceil((bytes.length + 1) / rate) * rate;
  const padded = new Uint8Array(paddedLength);
  padded.set(bytes);
  padded[bytes.length] ^= 0x01;
  padded[paddedLength - 1] ^= 0x80;
  const state: bigint[] = Array(25).fill(0n);
  for (let offset = 0; offset < padded.length; offset += rate) {
    for (let lane = 0; lane < rate / 8; lane += 1) {
      let value = 0n;
      for (let byte = 0; byte < 8; byte += 1) {
        value |= BigInt(padded[offset + lane * 8 + byte]) << BigInt(byte * 8);
      }
      state[lane] ^= value;
    }
    keccakF(state);
  }
  let out = '';
  for (let lane = 0; lane < 4; lane += 1) {
    let value = state[lane];
    for (let byte = 0; byte < 8; byte += 1) {
      out += Number(value & 0xffn).toString(16).padStart(2, '0');
      value >>= 8n;
    }
  }
  return out;
}

function word(value: bigint): string {
  const normalized = value < 0n ? (1n << 256n) + value : value;
  if (normalized < 0n || normalized >= 1n << 256n) throw new AbiError('value does not fit in 256 bits');
  return normalized.toString(16).padStart(64, '0');
}

function normalizeType(type: string): string {
  if (type === 'uint') return 'uint256';
  if (type === 'int') return 'int256';
  return type;
}

function parseNumber(value: string): bigint {
  try {
    return BigInt(value);
  } catch {
    throw new AbiError(`invalid number: ${value}`);
  }
}

function encodeAddress(value: string): string {
  const hex = value.startsWith('0x') ? value.slice(2) : value;
  if (!/^[0-9a-fA-F]{40}$/.test(hex)) throw new AbiError(`invalid address: ${value}`);
  return hex.toLowerCase().padStart(64, '0');
}

function encodeFixedBytes(value: string, size: number): string {
  const hex = value.startsWith('0x') ? value.slice(2) : value;
  if (hex.length !== size * 2 || !/^[0-9a-fA-F]*$/.test(hex)) throw new AbiError(`invalid bytes${size}: ${value}`);
  return hex.toLowerCase().padEnd(64, '0');
}

function encodeStatic(type: string, value: string): string {
  const normalized = normalizeType(type);
  if (normalized === 'address') return encodeAddress(value);
  if (normalized === 'bool') {
    if (value !== 'true' && value !== 'false') throw new AbiError(`invalid bool: ${value}`);
    return word(value === 'true' ? 1n : 0n);
  }
  if (normalized === 'string' || normalized === 'bytes') throw new AbiError('dynamic type in static encoder');
  const bytesMatch = /^bytes(\d+)$/.exec(normalized);
  if (bytesMatch) return encodeFixedBytes(value, Number(bytesMatch[1]));
  const uintMatch = /^uint(\d+)$/.exec(normalized);
  if (uintMatch) {
    const bits = Number(uintMatch[1]);
    if (bits < 8 || bits > 256 || bits % 8 !== 0) throw new AbiError(`unsupported uint type: ${type}`);
    const number = parseNumber(value);
    if (number < 0n || number >= 1n << BigInt(bits)) throw new AbiError(`uint${bits} out of range: ${value}`);
    return word(number);
  }
  const intMatch = /^int(\d+)$/.exec(normalized);
  if (intMatch) {
    const bits = Number(intMatch[1]);
    if (bits < 8 || bits > 256 || bits % 8 !== 0) throw new AbiError(`unsupported int type: ${type}`);
    const number = parseNumber(value);
    const min = -(1n << BigInt(bits - 1));
    const max = (1n << BigInt(bits - 1)) - 1n;
    if (number < min || number > max) throw new AbiError(`int${bits} out of range: ${value}`);
    return word(number);
  }
  throw new AbiError(`unsupported type: ${type}`);
}

function hexBytes(value: string): Uint8Array {
  const hex = value.startsWith('0x') ? value.slice(2) : value;
  if (hex.length % 2 !== 0 || !/^[0-9a-fA-F]*$/.test(hex)) throw new AbiError(`invalid bytes: ${value}`);
  const out = new Uint8Array(hex.length / 2);
  for (let index = 0; index < out.length; index += 1) {
    out[index] = Number.parseInt(hex.slice(index * 2, index * 2 + 2), 16);
  }
  return out;
}

function encodeDynamic(type: string, value: string): string {
  const bytes = type === 'string' ? new TextEncoder().encode(value) : hexBytes(value);
  const paddedLength = Math.ceil(bytes.length / 32) * 32;
  const padded = new Uint8Array(paddedLength);
  padded.set(bytes);
  let hex = '';
  for (const byte of padded) hex += byte.toString(16).padStart(2, '0');
  return word(BigInt(bytes.length)) + hex;
}

function isDynamic(type: string): boolean {
  const normalized = normalizeType(type);
  return normalized === 'string' || normalized === 'bytes';
}

export function encodeFunction(abi: AbiFunction[], functionName: string, args: string[]): string {
  const fn = abi.find((item) => item.type === 'function' && item.name === functionName);
  if (!fn) throw new AbiError(`function not found: ${functionName}`);
  const inputs = fn.inputs ?? [];
  if (inputs.length !== args.length) throw new AbiError(`expected ${inputs.length} arguments, got ${args.length}`);
  const signature = `${fn.name}(${inputs.map((input) => normalizeType(input.type)).join(',')})`;
  const selector = keccak256(signature).slice(0, 8);
  const heads: string[] = [];
  const tails: string[] = [];
  let tailOffset = inputs.length * 32;
  for (let index = 0; index < inputs.length; index += 1) {
    const type = normalizeType(inputs[index].type);
    if (isDynamic(type)) {
      heads.push(word(BigInt(tailOffset)));
      const encoded = encodeDynamic(type, args[index]);
      tails.push(encoded);
      tailOffset += encoded.length / 2;
    } else {
      heads.push(encodeStatic(type, args[index]));
    }
  }
  return `0x${selector}${heads.join('')}${tails.join('')}`;
}

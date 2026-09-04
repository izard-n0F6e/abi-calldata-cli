import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { AbiError, encodeFunction } from './abi.ts';
import type { AbiFunction } from './abi.ts';

function usage(): string {
  return `usage: abienc <abi.json> <function> [--args value,value]
example: abienc erc20.json transfer --args 0xabc...,100`;
}

function parseArgs(argv: string[]): { abiPath: string; functionName: string; args: string[] } {
  if (argv.length < 2) throw new AbiError(usage());
  const abiPath = argv[0];
  const functionName = argv[1];
  let rawArgs = '';
  for (let index = 2; index < argv.length; index += 1) {
    if (argv[index] === '--args') {
      rawArgs = argv[index + 1] ?? '';
      index += 1;
    } else if (argv[index] === '--help' || argv[index] === '-h') {
      throw new AbiError(usage());
    } else {
      throw new AbiError(`unknown option: ${argv[index]}`);
    }
  }
  const args = rawArgs.length === 0 ? [] : rawArgs.split(',').map((item) => item.trim());
  return { abiPath, functionName, args };
}

export function main(argv: string[] = process.argv.slice(2)): number {
  try {
    const { abiPath, functionName, args } = parseArgs(argv);
    const abi = JSON.parse(readFileSync(abiPath, 'utf8')) as AbiFunction[];
    if (!Array.isArray(abi)) throw new AbiError('ABI file must contain a JSON array');
    console.log(encodeFunction(abi, functionName, args));
    return 0;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error(`error: ${message}`);
    return 1;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.exitCode = main();
}

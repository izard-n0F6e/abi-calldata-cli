# abi-calldata-cli

A small TypeScript command-line tool for turning a JSON ABI and a function call into EVM calldata. It was built for quick environment audits where you want to inspect or replay a call without opening a full wallet stack.

## What it does
- Loads a JSON ABI array from disk and finds a function by name.
- Accepts comma-separated arguments through `--args`.
- Encodes common static types: `address`, `bool`, `uint<M>`, `int<M>`, and `bytes<M>`.
- Encodes dynamic `string` and `bytes` values with the correct head and tail offsets.
- Prints `0x` plus selector and encoded arguments as one hex string.

## Usage
```sh
git clone https://github.com/izard-n0F6e/abi-calldata-cli
cd abi-calldata-cli
node --experimental-strip-types src/cli.ts erc20.json transfer --args 0x000000000000000000000000000000000000dEaD,100
```

The ABI file should contain a normal function entry with `type`, `name`, and `inputs` fields.

Sample output starts with the familiar ERC-20 transfer selector:

```text
0xa9059cbb000000...
```

## Edge cases
- Addresses must be exactly 20 bytes after the optional `0x`.
- Integer values are range-checked against their declared bit width.
- `bool` accepts only `true` or `false`.
- Fixed bytes must match the declared length exactly.
- Tuples and arrays are not supported yet; the encoder stops with a clear error.
- Overloaded functions resolve to the first matching ABI entry.

## Tests
```sh
npm test
```

The test suite covers selectors, static words, dynamic offsets, and argument validation.

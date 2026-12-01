// @ts-nocheck
/**
 * seal.ts - anchor the SHA-256 of a file in the Notary contract.
 * Usage: pnpm seal <file> [label]    (needs NOTARY_ADDRESS and QORE_MNEMONIC in .env)
 * The account must have a live EVM window (pnpm window open).
 */
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { basename } from "node:path";
import { createPublicClient, createWalletClient, http, parseAbi } from "viem";
import { mnemonicToAccount } from "viem/accounts";
import { qorechainTestnet } from "@qorechain/evm";

const abi = parseAbi([
  "function seal(bytes32 digest, string label)",
  "function lookup(bytes32 digest) view returns (address sealer, uint64 blockNumber, uint64 timestamp, string label)",
]);

const file = process.argv[2];
if (!file) throw new Error("usage: pnpm seal <file> [label]");
const address = process.env.NOTARY_ADDRESS as `0x${string}` | undefined;
const mnemonic = process.env.QORE_MNEMONIC?.trim();
if (!address || !mnemonic) throw new Error("Set NOTARY_ADDRESS and QORE_MNEMONIC in .env");

const digest = ("0x" + createHash("sha256").update(readFileSync(file)).digest("hex")) as `0x${string}`;
const label = process.argv[3] ?? basename(file);
const account = mnemonicToAccount(mnemonic);
const transport = http("https://evm-testnet.qore.host");
const pub = createPublicClient({ chain: qorechainTestnet, transport });
const wallet = createWalletClient({ account, chain: qorechainTestnet, transport });

const hash = await wallet.writeContract({ address, abi, functionName: "seal", args: [digest, label] });
console.log(`digest:  ${digest}`);
console.log(`sealed:  ${hash}`);
const receipt = await pub.waitForTransactionReceipt({ hash });
console.log(`status:  ${receipt.status} in block ${receipt.blockNumber}`);

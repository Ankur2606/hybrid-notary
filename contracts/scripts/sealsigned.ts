// @ts-nocheck
/**
 * sealsigned.ts - seal a file in PQNotary with an ML-DSA-87 receipt.
 * Usage: pnpm sealsigned <file> [label]   (needs PQNOTARY_ADDRESS and QORE_MNEMONIC in .env, live EVM window)
 * The ML-DSA-87 key is derived from the same mnemonic the account uses.
 */
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { basename } from "node:path";
import { createPublicClient, createWalletClient, http, parseAbi, bytesToHex, hexToBytes } from "viem";
import { mnemonicToAccount } from "viem/accounts";
import { qorechainTestnet } from "@qorechain/evm";
import { deriveUnifiedAccount, pqcSign, pqcVerify } from "@qorechain/sdk";

const abi = parseAbi([
  "function sealSigned(bytes32 digest, string label, uint64 deadline, bytes pqSignature)",
  "function receiptMessage(bytes32 digest, address sealer, uint64 nonce, uint64 deadline) view returns (bytes)",
  "function nonces(address) view returns (uint64)",
  "function verifyReceipt(bytes32 digest, bytes pubkey, bytes pqSignature) view returns (bool)",
]);
const file = process.argv[2];
const address = process.env.PQNOTARY_ADDRESS as `0x${string}`;
const mnemonic = process.env.QORE_MNEMONIC?.trim();
if (!file || !address || !mnemonic) throw new Error("usage: pnpm sealsigned <file> [label]; set PQNOTARY_ADDRESS and QORE_MNEMONIC");

const digest = ("0x" + createHash("sha256").update(readFileSync(file)).digest("hex")) as `0x${string}`;
const label = process.argv[3] ?? basename(file);
const evm = mnemonicToAccount(mnemonic);
const unified = await deriveUnifiedAccount(mnemonic, 0);
const transport = http("https://evm-testnet.qore.host");
const pub = createPublicClient({ chain: qorechainTestnet, transport });
const wallet = createWalletClient({ account: evm, chain: qorechainTestnet, transport });

const nonce = await pub.readContract({ address, abi, functionName: "nonces", args: [evm.address] });
const deadline = BigInt(Math.floor(Date.now() / 1000) + 3600);
const message = await pub.readContract({ address, abi, functionName: "receiptMessage", args: [digest, evm.address, nonce, deadline] });
const sig = pqcSign(unified.pqc.secretKey, hexToBytes(message));
console.log(`local ML-DSA-87 check: ${pqcVerify(unified.pqc.publicKey, hexToBytes(message), sig)}`);
console.log(`digest:   ${digest}`);
const hash = await wallet.writeContract({ address, abi, functionName: "sealSigned", args: [digest, label, deadline, bytesToHex(sig)], gas: 3_000_000n });
console.log(`sealed:   ${hash}`);
const r = await pub.waitForTransactionReceipt({ hash });
console.log(`status:   ${r.status} in block ${r.blockNumber}, gas ${r.gasUsed}`);
const ok = await pub.readContract({ address, abi, functionName: "verifyReceipt", args: [digest, bytesToHex(unified.pqc.publicKey), bytesToHex(sig)] });
console.log(`verifyReceipt on chain: ${ok}`);

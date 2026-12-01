// @ts-nocheck
/**
 * deploy-pq.ts - deploy PQNotary with viem (no prompts).
 * Needs QORE_MNEMONIC in .env and a live EVM window (pnpm window open).
 */
import { readFileSync } from "node:fs";
import { createPublicClient, createWalletClient, http } from "viem";
import { mnemonicToAccount } from "viem/accounts";
import { qorechainTestnet } from "@qorechain/evm";

const art = JSON.parse(readFileSync("artifacts/contracts/PQNotary.sol/PQNotary.json", "utf8"));
const account = mnemonicToAccount(process.env.QORE_MNEMONIC!.trim());
const transport = http("https://evm-testnet.qore.host");
const pub = createPublicClient({ chain: qorechainTestnet, transport });
const wallet = createWalletClient({ account, chain: qorechainTestnet, transport });

const hash = await wallet.deployContract({ abi: art.abi, bytecode: art.bytecode, gas: 3_000_000n });
console.log(`deploy tx: ${hash}`);
const r = await pub.waitForTransactionReceipt({ hash });
console.log(`status: ${r.status}, block ${r.blockNumber}`);
console.log(`PQNotary: ${r.contractAddress}`);

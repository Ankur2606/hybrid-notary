import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { network } from "hardhat";
import { concat, keccak256, toHex, type Hex } from "viem";

const DIGEST = ("0x" + "ab".repeat(32)) as Hex;
const FAR = 4102444800n; // year 2100

describe("PQNotary", async () => {
  const { viem } = await network.create();
  const test = await viem.getTestClient();
  const [alice, bob] = await viem.getWalletClients();

  // Install the mock precompile code at the two QoreChain addresses.
  const mock = await viem.deployContract("MockPqc");
  const pub = await viem.getPublicClient();
  const code = (await pub.getCode({ address: mock.address })) as Hex;
  await test.setCode({ address: "0x0000000000000000000000000000000000000a01", bytecode: code });
  await test.setCode({ address: "0x0000000000000000000000000000000000000a02", bytecode: code });

  const keyOf = (a: Hex) => concat([toHex("key"), a]);
  const sign = async (n: Awaited<ReturnType<typeof viem.deployContract<"PQNotary">>>, who: Hex, digest: Hex, nonce: bigint, deadline: bigint) => {
    const msg = (await n.read.receiptMessage([digest, who, nonce, deadline])) as Hex;
    return keccak256(concat([keyOf(who), msg]));
  };

  it("seals with a valid receipt and stores the key hash", async () => {
    const n = await viem.deployContract("PQNotary");
    const sig = await sign(n, alice.account.address, DIGEST, 0n, FAR);
    await viem.assertions.emit(n.write.sealSigned([DIGEST, "contract.pdf", FAR, sig]), n, "SealedSigned");
    const r = (await n.read.lookup([DIGEST])) as unknown as [Hex, bigint, bigint, string, Hex, boolean];
    assert.equal(r[0].toLowerCase(), alice.account.address.toLowerCase());
    assert.equal(r[3], "contract.pdf");
    assert.equal(r[4], keccak256(keyOf(alice.account.address)));
    assert.equal(r[5], true);
    assert.equal(await n.read.nonces([alice.account.address]), 1n);
    assert.equal(await n.read.sealCount(), 1n);
  });

  it("rejects a signature made for another digest", async () => {
    const n = await viem.deployContract("PQNotary");
    const other = ("0x" + "cd".repeat(32)) as Hex;
    const sig = await sign(n, alice.account.address, other, 0n, FAR);
    await assert.rejects(n.write.sealSigned([DIGEST, "x", FAR, sig]));
  });

  it("rejects a signature made by another account (classical key alone is not enough)", async () => {
    const n = await viem.deployContract("PQNotary");
    const sig = await sign(n, bob.account.address, DIGEST, 0n, FAR);
    await assert.rejects(n.write.sealSigned([DIGEST, "x", FAR, sig], { account: alice.account }));
  });

  it("rejects a replayed nonce", async () => {
    const n = await viem.deployContract("PQNotary");
    const sig0 = await sign(n, alice.account.address, DIGEST, 0n, FAR);
    await n.write.sealSigned([DIGEST, "first", FAR, sig0]);
    const d2 = ("0x" + "ee".repeat(32)) as Hex;
    await assert.rejects(n.write.sealSigned([d2, "replay", FAR, sig0]));
  });

  it("rejects an expired receipt", async () => {
    const n = await viem.deployContract("PQNotary");
    const sig = await sign(n, alice.account.address, DIGEST, 0n, 1n);
    await assert.rejects(n.write.sealSigned([DIGEST, "late", 1n, sig]));
  });

  it("refuses an account with no registered key", async () => {
    const n = await viem.deployContract("PQNotary");
    const [, , c] = await viem.getWalletClients();
    await test.setBalance({ address: "0x000000000000000000000000000000000000dEaD", value: 10n ** 20n });
    await test.impersonateAccount({ address: "0x000000000000000000000000000000000000dEaD" });
    await assert.rejects(
      n.write.sealSigned([DIGEST, "x", FAR, "0x00"], { account: "0x000000000000000000000000000000000000dEaD" }),
    );
    void c;
  });

  it("refuses a key without a proof of possession", async () => {
    const n = await viem.deployContract("PQNotary");
    await test.setBalance({ address: "0x000000000000000000000000000000000000bEEF", value: 10n ** 20n });
    await test.impersonateAccount({ address: "0x000000000000000000000000000000000000bEEF" });
    await assert.rejects(
      n.write.sealSigned([DIGEST, "x", FAR, "0x00"], { account: "0x000000000000000000000000000000000000bEEF" }),
    );
  });

  it("re-verifies a stored receipt with verifyReceipt", async () => {
    const n = await viem.deployContract("PQNotary");
    const sig = await sign(n, alice.account.address, DIGEST, 0n, FAR);
    await n.write.sealSigned([DIGEST, "x", FAR, sig]);
    assert.equal(await n.read.verifyReceipt([DIGEST, keyOf(alice.account.address), sig]), true);
    assert.equal(await n.read.verifyReceipt([DIGEST, keyOf(bob.account.address), sig]), false);
  });

  it("refuses a second seal of the same digest", async () => {
    const n = await viem.deployContract("PQNotary");
    const s0 = await sign(n, alice.account.address, DIGEST, 0n, FAR);
    await n.write.sealSigned([DIGEST, "first", FAR, s0]);
    const s1 = await sign(n, alice.account.address, DIGEST, 1n, FAR);
    await assert.rejects(n.write.sealSigned([DIGEST, "second", FAR, s1]));
  });

  // Regression tests for the QCAI stage 1 findings, see docs/AUDIT.md.
  it("QCAI F1: a failed seal does not consume the nonce, a good one consumes exactly one", async () => {
    const n = await viem.deployContract("PQNotary");
    const bad = keccak256("0x1234");
    await assert.rejects(n.write.sealSigned([DIGEST, "x", FAR, bad]));
    assert.equal(await n.read.nonces([alice.account.address]), 0n);
    const sig = await sign(n, alice.account.address, DIGEST, 0n, FAR);
    await n.write.sealSigned([DIGEST, "x", FAR, sig]);
    assert.equal(await n.read.nonces([alice.account.address]), 1n);
    assert.equal(await n.read.nonces([bob.account.address]), 0n);
  });

  it("QCAI F3: a front runner who copies the calldata cannot seal in their own name", async () => {
    const n = await viem.deployContract("PQNotary");
    const sig = await sign(n, alice.account.address, DIGEST, 0n, FAR);
    await assert.rejects(n.write.sealSigned([DIGEST, "stolen", FAR, sig], { account: bob.account }));
    const r = (await n.read.lookup([DIGEST])) as unknown as [Hex];
    assert.equal(r[0], "0x0000000000000000000000000000000000000000");
    await n.write.sealSigned([DIGEST, "mine", FAR, sig], { account: alice.account });
  });

  it("QCAI F2: lookup cost does not depend on how many seals exist", async () => {
    const n = await viem.deployContract("PQNotary");
    for (let i = 0; i < 5; i++) {
      const d = keccak256(toHex(`doc${i}`));
      await n.write.sealSigned([d, `doc${i}`, FAR, await sign(n, alice.account.address, d, BigInt(i), FAR)]);
    }
    const g = await pub.estimateContractGas({ address: n.address, abi: n.abi, functionName: "lookup", args: [DIGEST] });
    assert.ok(g < 80000n);
  });
});

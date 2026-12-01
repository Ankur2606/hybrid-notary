import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { network } from "hardhat";

const DIGEST = "0x" + "ab".repeat(32);

describe("Notary", async () => {
  const { viem } = await network.create();

  it("seals a digest and returns it from lookup", async () => {
    const notary = await viem.deployContract("Notary");
    await viem.assertions.emit(notary.write.seal([DIGEST as `0x${string}`, "q day plan.pdf"]), notary, "Sealed");
    const [sealer, , , label] = (await notary.read.lookup([DIGEST as `0x${string}`])) as unknown as [string, bigint, bigint, string];
    assert.notEqual(sealer, "0x0000000000000000000000000000000000000000");
    assert.equal(label, "q day plan.pdf");
    assert.equal(await notary.read.sealCount(), 1n);
  });

  it("refuses a second seal of the same digest", async () => {
    const notary = await viem.deployContract("Notary");
    await notary.write.seal([DIGEST as `0x${string}`, "first"]);
    await assert.rejects(notary.write.seal([DIGEST as `0x${string}`, "second"]));
  });

  it("refuses the zero digest", async () => {
    const notary = await viem.deployContract("Notary");
    await assert.rejects(notary.write.seal([("0x" + "00".repeat(32)) as `0x${string}`, "x"]));
  });

  it("reports an unknown digest as unsealed", async () => {
    const notary = await viem.deployContract("Notary");
    const [sealer] = (await notary.read.lookup([DIGEST as `0x${string}`])) as unknown as [string];
    assert.equal(sealer, "0x0000000000000000000000000000000000000000");
  });
});

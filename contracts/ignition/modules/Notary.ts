import { buildModule } from "@nomicfoundation/hardhat-ignition/modules";

/**
 * Deploys Notary. On QoreChain the deployer needs a registered ML-DSA-87 key
 * and a live EVM authorisation window first (pnpm window register, pnpm window open).
 */
export default buildModule("NotaryModule", (m) => {
  const notary = m.contract("Notary");
  return { notary };
});

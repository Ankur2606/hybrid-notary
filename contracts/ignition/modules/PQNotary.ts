import { buildModule } from "@nomicfoundation/hardhat-ignition/modules";

/** Deploys PQNotary. Same preconditions as Notary: registered ML-DSA-87 key and a live EVM window. */
export default buildModule("PQNotaryModule", (m) => {
  const notary = m.contract("PQNotary");
  return { notary };
});

# QCAI audit and post quantum design

Contract audited: `contracts/contracts/PQNotary.sol`, setting Ethereum (EVM/Solidity), on the QoreChain dashboard Contract Auditor (testnet toggle on).

## Where the post quantum checks are

| Call | Where | What it protects | Tests |
| --- | --- | --- |  --- |
| `pqcKeyStatus(msg.sender)` at 0x...0A02 | `sealSigned` | The sender must have a registered ML-DSA-87 key, algorithm id 1, with a verified proof of possession. Registration can skip the proof, so `registered` alone is never trusted. | refuses an account with no registered key, refuses a key without a proof of possession |
| `pqcVerify(pubkey, sig, message)` at 0x...0A01 | `sealSigned` | The seal is stored only if the account's own ML-DSA-87 key signed (domain, chain id, contract, digest, sealer, nonce, deadline). A stolen classical key cannot produce this signature. | rejects a signature for another digest, rejects another account, rejects a replayed nonce, rejects an expired receipt |
| `pqcVerify` again | `verifyReceipt` (view) | Anyone can re-check a stored receipt later from the public key and the signature in the `SealedSigned` event. | re-verifies a stored receipt |
| `pqcKeyStatus(sealer)` | `lookup` | Reports whether the key that signed is still the key registered for the account, so a rotation after sealing is visible. | seals with a valid receipt (checks the flag) |

The unit tests run on a simulated network where a small mock sits at the two precompile addresses (`contracts/mocks/MockPqc.sol`). The real precompiles are exercised on the QoreChain testnet, see PROOF.md: the signed seal there passed `pqcVerify` on chain and `verifyReceipt` returns true.

## Stage 1 (first QCAI run)

Result: security score 85, risk MEDIUM, 3 findings, quantum readiness "Not scored" (expected for the EVM setting, see the build FAQ). Screenshots: `docs/audit/stage1-report-top.png`, `docs/audit/stage1-report-findings.png`.

| # | Finding as reported | Severity | Assessment | Resolution |
| --- | --- | --- | --- | --- |
| F1 | Nonce increment in `sealSigned` open to a race or reentrancy | Medium | Does not apply. The only external calls are two `view` precompile calls, so nothing can reenter, and a transaction is atomic: the nonce moves only after the signature verified, in the same transaction. | Regression test: a failed seal does not consume the nonce, a good one consumes exactly one, and other accounts are unaffected. No contract change needed. |
| F2 | `seals` mapping grows without bound | Low | A mapping read costs the same at any size. Growth is the point of a notary, each seal pays its own storage. | Regression test: `lookup` gas stays flat after more seals. Documented, no contract change. |
| F3 | Front running, no commit and reveal | Info | Does not apply. The receipt signature binds the sealer address and the nonce, so copying a pending transaction from another account fails `pqcVerify`, since the precompile checks the key registered for `msg.sender`. | Regression test: a copy of Alice's calldata sent by Bob reverts and the digest stays unsealed, then Alice's own send succeeds. |

All three are covered by tests named `QCAI F1`, `QCAI F2`, `QCAI F3` in `contracts/test/PQNotary.ts`.

## Stage 2 (second QCAI run)

Run on 2 December after the free daily reset, same settings (testnet toggle, Ethereum EVM). Result: security score 85, risk MEDIUM, 3 findings, quantum readiness "Not scored" (expected). Screenshots: `docs/audit/stage2-report-top.png`, `docs/audit/stage2-report-findings.png`.

| # | Finding as reported | Severity | Assessment | Resolution |
| --- | --- | --- | --- | --- |
| S1 | Potential front running in nonce management: an attacker front runs a transaction to increment the nonce | Medium | Does not apply. The nonce lives per sealer and only moves inside `sealSigned` after `pqcVerify` passes, in the same atomic transaction. Nobody can increment another account's nonce: a front running copy carries a signature over the attacker's own key and nonce, not the victim's. | Same regression tests as stage 1 F1 and F3 (`QCAI F1`, `QCAI F3`). No contract change needed. |
| S2 | Unbounded storage growth | Low | Same as stage 1 F2. Mapping reads cost the same at any size and each seal pays its own storage. | Regression test `QCAI F2`. Documented, no contract change. |
| S3 | Missing ERC standards compliance (no ERC-165 or ERC-721) | Info | Accepted as designed. A notary stores seals, it is not a token and does not receive arbitrary contract calls, so no token interface applies. | Documented here, no contract change. |

Two independent runs a day apart produced the same score and overlapping findings, and every finding across both is either covered by a regression test or documented as accepted.

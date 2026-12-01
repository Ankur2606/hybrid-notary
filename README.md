# Hybrid Notary

A document notary where every seal carries a post quantum receipt, and the receipt is checked three times: by the chain, by the contract, and by your browser.

Built for Build Before Q-Day. Live app: https://hybrid-notary-qday.netlify.app

## What is new here

Most notaries trust the account that sends the transaction. Here the account has to prove it holds its ML-DSA-87 key, inside the contract, before anything is stored.

1. **The contract verifies ML-DSA-87 itself.** `PQNotary.sealSigned` reads the account's registered key through `pqcKeyStatus`, requires algorithm 1 with a verified proof of possession, and runs `pqcVerify` over a receipt that binds the chain id, the contract, the document digest, the sealer, a nonce and a deadline. Someone with only the classical secp256k1 key cannot seal.
2. **Receipts can be re-verified later by anyone.** The signature is emitted in the `SealedSigned` event and `verifyReceipt` checks it again on chain at any time.
3. **Three independent checks, one click.** The web app asks the chain to verify the receipt (the precompile), then verifies the same receipt in your browser with a separate ML-DSA-87 implementation, and shows whether the signing key is still the account's registered key. A key rotation after sealing is visible, not silent.
4. **Private by construction.** Only the 32 byte SHA-256 of the file leaves the browser.
5. **Audited and documented.** Two QCAI runs, each finding assessed and pinned by a test, in `docs/AUDIT.md`.

Compared with what else is on the board (source verification, address claims, sealed messages), this is a general purpose proof of existence for any file, with the post quantum check inside the contract rather than only at the transaction layer.

## Layout

| Path | What it is |
| --- | --- |
| `contracts/contracts/PQNotary.sol` | The notary with signed receipts. Current contract. |
| `contracts/contracts/Notary.sol` | First version, anchors a digest from an account that has a registered key. Kept for the record, deployed earlier. |
| `contracts/contracts/mocks/MockPqc.sol` | Test double for the two precompiles, used only in unit tests |
| `contracts/test/` | Hardhat tests, 16 passing |
| `contracts/scripts/` | `window.ts` (register key, open window), `deploy-pq.ts`, `sealsigned.ts` |
| `apps/web/` | Vite and React verifier |
| `docs/AUDIT.md` | QCAI audit and where every post quantum call is |
| `AI_USAGE.md` | How AI was used on this project |
| `PROOF.md` | Every testnet address and transaction hash |

## Run it

```sh
cd contracts
pnpm install
pnpm test                       # 16 tests on the simulated network
cp .env.example .env            # set QORE_MNEMONIC (a throwaway testnet phrase)
pnpm window status
pnpm window register            # once, registers the ML-DSA-87 key
pnpm window open                # hybrid signed, opens the EVM window
pnpm deploy:pq                  # deploys PQNotary
PQNOTARY_ADDRESS=0x... pnpm sealsigned ./some-file.pdf "label"

cd ../apps/web
pnpm install
VITE_NOTARY_ADDRESS=0x... pnpm build
```

## Testnet proof

See `PROOF.md`. The signed seal there passed `pqcVerify` on the real testnet and `verifyReceipt` returned true.

## Credits

QoreChain SDK (`@qorechain/sdk`, `@qorechain/evm`), the `create-qorechain-dapp` templates, viem, Hardhat. The contracts, tests, app and docs were written during the fest. Licence: Apache 2.0.

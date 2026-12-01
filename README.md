# Hybrid Notary

A document notary for QoreChain. You seal the SHA-256 fingerprint of a file in a small Solidity contract, from an account whose every native action is signed twice (secp256k1 and ML-DSA-87). Anyone can later drop the same file into the web app, see whether it was sealed, by which account, in which block, and inspect the on chain proof that the validators checked both signatures.

Built for Build Before Q-Day, Quantum Pass level. Live app: https://hybrid-notary-qday.netlify.app

## Why this shape

A notary is the clearest case for post quantum signatures. A fingerprint sealed today has to stay trustworthy for years, which is exactly the window in which a classical key could be broken. Here the sealing account has a registered ML-DSA-87 key, and QoreChain only admits its EVM transactions inside a window opened with a hybrid signed message, so stealing the classical key alone does not let an attacker seal or spend as that account.

## Layout

| Path | What it is |
| --- | --- |
| `contracts/` | Hardhat 3 project (scaffolded with `create-qorechain-dapp -t hardhat`): `Notary.sol`, tests, Ignition deploy module, `scripts/window.ts` (register key, open window) and `scripts/seal.ts` |
| `apps/web/` | Vite and React app (scaffolded with `create-qorechain-dapp -t fullstack-web`): drop a file to check it, paste a transaction hash to inspect the hybrid proof |

## Commands I ran

```sh
npx create-qorechain-dapp@latest contracts -t hardhat --network testnet --package-manager pnpm
npx create-qorechain-dapp@latest web -t fullstack-web --network testnet --package-manager pnpm
```

## Run it

```sh
cd contracts
pnpm install
pnpm test                 # 4 tests on the simulated network
cp .env.example .env      # set QORE_MNEMONIC (a throwaway testnet phrase)
pnpm window status
pnpm window register      # once, registers the ML-DSA-87 key
pnpm window open          # hybrid signed, opens the EVM window
pnpm deploy:testnet       # deploys Notary
NOTARY_ADDRESS=0x... pnpm seal ./some-file.pdf "label"

cd ../apps/web
pnpm install
VITE_NOTARY_ADDRESS=0x... pnpm build
```

## Testnet proof

See `PROOF.md` for the account, the key registration and window open hashes, the contract address, the seal transaction and the verification output.

## Credits

QoreChain SDK (`@qorechain/sdk`, `@qorechain/evm`) and the `create-qorechain-dapp` templates. Everything else was written during the fest. Licence: Apache 2.0.

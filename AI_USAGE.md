# AI usage

Best AI Native Build: this file records how AI was used, what it produced and what the human did.

## Short version

Bhavya Pratap Singh Tomar owns the project, the accounts and every decision that spends or publishes something. An AI agent (Instinct, a task agent working under his instructions) wrote and ran the code, deployed it, and produced the docs and video. It worked alone through the night while he slept, so the human contribution is direction and approval, not typing.

## The human contribution

- Chose to enter Build Before Q-Day, set the Quantum Pass level and set the rules for the work: latest tech, real innovation, proof of work, no filler text.
- Signed in to the fest and connected GitHub himself. Decides the X and QoreX wallet connections, which need his own accounts.
- Directed the agent to create a fresh throwaway testnet wallet for the demo and keep its seed in a vault, shared with him through a one time copy link. The seed never appears in the repo.
- Owns the final form submission.

## What the AI agent did

1. Read the fest rules, prizes, FAQ, workshop pages and the live project list, and picked a shape that is not a copy of anything on the board.
2. Scaffolded with `create-qorechain-dapp` (hardhat and fullstack web templates), as the rules ask.
3. Created the wallet, claimed faucet QOR, registered the ML-DSA-87 key, opened the EVM window with a hybrid signed message.
4. Wrote `Notary.sol` (first version) and then `PQNotary.sol`, where the contract verifies an ML-DSA-87 receipt itself through the `pqcVerify` and `pqcKeyStatus` precompiles.
5. Wrote the Hardhat tests (16 passing), including regression tests for the QCAI findings.
6. Wrote the React verifier that checks a file against the chain, then verifies the receipt on chain and again in the browser.
7. Deployed to the QoreChain testnet and Netlify, sealed a real document, recorded every hash in `PROOF.md`.
8. Ran the QCAI Contract Auditor, assessed each finding and wrote `docs/AUDIT.md`.
9. Produced the cover image and the demo video (generated slides, real screenshots of the live app, synthetic voice).

## How the work was checked

- Every claim in the README maps to a transaction hash or a command in `PROOF.md`. The agent re-read each result from the chain, not from its own logs.
- The seal was verified three ways: the validators logged `pqc_hybrid_verify` as verified for the window transaction, the contract ran `pqcVerify` on the receipt, and the browser verifies the same receipt with an independent ML-DSA-87 implementation.
- Tests run with `pnpm test`. They use a mock at the precompile addresses, which is stated in `docs/AUDIT.md`, and the real precompile is covered by the testnet transactions.
- The first QCAI report had three findings. Two of them did not apply and the agent said so with the reasoning, then pinned each with a test, instead of changing code to please the tool.

## What went wrong along the way

- The first version of the notary only relied on the chain's transaction level check and did not call the precompiles from the contract. Reading the PQ dApp requirements made that gap clear, so the agent added `PQNotary` and kept `Notary` as the first version.
- The dashboard auditor opened on mainnet. The agent saw the cost dialog, cancelled, switched to testnet and then ran the audit. No mainnet funds were touched.
- A time estimate for the deadline was wrong at one point (minutes versus a full day). It was caught by re-reading the rules page.

## Tools

An AI agent with a sandbox, Hardhat 3, viem, `@qorechain/sdk`, Vite and React, Netlify, headless Chrome and ffmpeg for the video, a synthetic voice for the narration.

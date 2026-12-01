# Testnet proof

Network: qorechain-diana (EVM chain id 9800). Throwaway testnet account, no value.

| Item | Value |
| --- | --- |
| Account | qor152269rf6gyzg0tjfv7kwmlju84wamgdfx2zg0q (0xA295A28D3A410487AE4967ACeDFE5c3d5dddA1A9) |
| ML-DSA-87 key registration tx | 5B406561E79D155A15A2B77189973DD28EE870473BE81559FB8A3D402A313448 |
| Hybrid signed EVM window open tx | 5F1970978A47822E68E0399F70536075ACB0D23D21C30CBC79E2F23BE6C5E833 |
| Notary contract | 0x90d85713d19D0aD3A3b34642E5816c3C3032f6c1 |
| Seal tx (EVM) | 0x589e31401651fa994cdd90c2ea8a6ec32559d01f6eeff914f4bd45725ed143f6, block 11110725 |
| Sealed file | demo-document.txt, sha256 218ae333d36d5992b0100a409fc81fef3ac1457eecccb6580985d9fc4b98d10c |

## Check the hybrid signature yourself

```sh
curl -s https://api-testnet.qore.host/cosmos/tx/v1beta1/txs/5F1970978A47822E68E0399F70536075ACB0D23D21C30CBC79E2F23BE6C5E833 \
  | jq '.tx_response.events[] | select(.type=="pqc_hybrid_verify")'
```

Result when I ran it: code 0, event pqc_hybrid_verify with algorithm_id dilithium5 and status verified, and the transaction body carries the PQCHybridSignature extension.

## Check the seal

Drop `demo-document.txt` from this repo into the live app, or call `lookup(bytes32)` on the contract with the digest above. The sealer is the account above.

Live app: https://hybrid-notary-qday.netlify.app

## PQNotary (signed receipts), current contract

| Item | Value |
| --- | --- |
| Window open tx (hybrid signed) | 1C2CB3554CE286115E044FF94DF9C4A079FD53B874379B744A507CCBFF310985 |
| PQNotary deploy tx | 0xbd740bc7b0c93ee149ea573b3d62d63cfb0eb26580aaeb7aa529a08549cc5574 (block 11112683) |
| PQNotary contract | 0x0a59b13bc359ed0baa8d08d1f1cdeb6ad4039871 |
| Signed seal tx | 0x105f9a3398aa7c84d101ee4b667e1966fa6f81b3d2fc7b1be2310843c0bd07bd (block 11112699) |
| Sealed file | demo-document.txt, sha256 218ae333d36d5992b0100a409fc81fef3ac1457eecccb6580985d9fc4b98d10c |

The seal call passed the receipt through the real `pqcVerify` precompile on testnet. `verifyReceipt(digest, pubkey, signature)` returned true afterwards, and the web app re-verifies the same signature in the browser.

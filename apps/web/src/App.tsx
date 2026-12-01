import { useState } from "react";
import { createPublicClient, http, parseAbi, hexToBytes, type Hex } from "viem";
import { pqcVerify } from "@qorechain/sdk";

const NOTARY = (import.meta.env.VITE_NOTARY_ADDRESS ?? "") as string;
const EXPLORER = "https://explore.qore.network";

async function sha256Hex(buf: ArrayBuffer): Promise<string> {
  const d = await crypto.subtle.digest("SHA-256", buf);
  return Array.from(new Uint8Array(d), (b) => b.toString(16).padStart(2, "0")).join("");
}

const abi = parseAbi([
  "function lookup(bytes32 digest) view returns (address sealer, uint64 blockNumber, uint64 timestamp, string label, bytes32 keyHash, bool keyStillRegistered)",
  "function receiptMessage(bytes32 digest, address sealer, uint64 nonce, uint64 deadline) view returns (bytes)",
  "function verifyReceipt(bytes32 digest, bytes pubkey, bytes pqSignature) view returns (bool)",
  "event SealedSigned(bytes32 indexed digest, address indexed sealer, bytes32 indexed keyHash, uint64 nonce, uint64 deadline, string label, bytes pqSignature)",
]);
const keyAbi = parseAbi([
  "function pqcKeyStatus(address account) view returns (bool registered, uint8 algorithmId, bytes pubkey, bool possessionProven)",
]);
const KEY_PRECOMPILE = "0x0000000000000000000000000000000000000a02" as const;
const client = createPublicClient({ transport: http("/evm") });

interface Found {
  sealer: string;
  block: number;
  time: number;
  label: string;
  keyStillRegistered: boolean;
  chainVerified: boolean;
  browserVerified: boolean;
  nonce: number;
}

async function lookupDigest(digest: string): Promise<Found | null> {
  const d = ("0x" + digest) as Hex;
  const addr = NOTARY as Hex;
  const [sealer, block, time, label, , still] = await client.readContract({ address: addr, abi, functionName: "lookup", args: [d] });
  if (/^0x0+$/.test(sealer)) return null;
  const logs = await client.getLogs({ address: addr, event: abi[3], args: { digest: d }, fromBlock: block, toBlock: block });
  const ev = logs[0]?.args;
  if (!ev || ev.pqSignature === undefined) throw new Error("The seal exists but its receipt event was not found in its block.");
  const [, , pubkey] = await client.readContract({ address: KEY_PRECOMPILE, abi: keyAbi, functionName: "pqcKeyStatus", args: [sealer] });
  const chainVerified = await client.readContract({ address: addr, abi, functionName: "verifyReceipt", args: [d, pubkey, ev.pqSignature] });
  const message = await client.readContract({ address: addr, abi, functionName: "receiptMessage", args: [d, sealer, ev.nonce!, ev.deadline!] });
  const browserVerified = pqcVerify(hexToBytes(pubkey), hexToBytes(message), hexToBytes(ev.pqSignature));
  return { sealer, block: Number(block), time: Number(time), label, keyStillRegistered: still, chainVerified, browserVerified, nonce: Number(ev.nonce) };
}

interface TxProof {
  code: number;
  height: string;
  hasHybridExtension: boolean;
  verified: boolean;
}

async function inspectTx(hash: string): Promise<TxProof> {
  const res = await fetch(`/lcd/cosmos/tx/v1beta1/txs/${hash.trim().replace(/^0x/, "")}`);
  if (!res.ok) throw new Error(`The chain has no transaction with that hash (HTTP ${res.status}).`);
  const j = await res.json();
  const ext = JSON.stringify(j.tx?.body ?? {}).includes("PQCHybridSignature");
  const ev = (j.tx_response?.events ?? []).find((e: { type: string }) => e.type === "pqc_hybrid_verify");
  const status = ev?.attributes?.find((a: { key: string }) => a.key === "status")?.value;
  return { code: j.tx_response?.code ?? -1, height: j.tx_response?.height ?? "?", hasHybridExtension: ext, verified: status === "verified" };
}

export function App(): JSX.Element {
  const [file, setFile] = useState<string>("");
  const [digest, setDigest] = useState("");
  const [found, setFound] = useState<Awaited<ReturnType<typeof lookupDigest>> | "none" | null>(null);
  const [fileErr, setFileErr] = useState("");
  const [hash, setHash] = useState("");
  const [proof, setProof] = useState<TxProof | null>(null);
  const [txErr, setTxErr] = useState("");

  async function onFile(f: File | undefined): Promise<void> {
    if (!f) return;
    setFileErr("");
    setFound(null);
    setFile(f.name);
    const d = await sha256Hex(await f.arrayBuffer());
    setDigest(d);
    if (!NOTARY) return setFileErr("This build has no Notary contract address yet.");
    try {
      setFound((await lookupDigest(d)) ?? "none");
    } catch (e) {
      setFileErr(e instanceof Error ? e.message : String(e));
    }
  }

  async function onInspect(): Promise<void> {
    setTxErr("");
    setProof(null);
    try {
      setProof(await inspectTx(hash));
    } catch (e) {
      setTxErr(e instanceof Error ? e.message : String(e));
    }
  }

  return (
    <main>
      <header>
        <p className="tag">QoreChain testnet</p>
        <h1>Hybrid Notary</h1>
        <p className="lede">
          Every seal carries a post quantum receipt: the sealer signs it with ML-DSA-87 and the contract checks it on chain before it stores anything. Drop a file to see if it was sealed, by whom and when, and re-verify the receipt yourself. Nothing leaves your browser except a 32 byte hash.
        </p>
      </header>

      <section>
        <h2>1. Check a document</h2>
        <input type="file" onChange={(e) => void onFile(e.target.files?.[0])} />
        {digest && (
          <p className="mono">
            {file}: sha256 {digest}
          </p>
        )}
        {fileErr && <p className="bad">{fileErr}</p>}
        {found === "none" && <p className="bad">Not sealed. No account has anchored this exact file.</p>}
        {found && found !== "none" && (
          <div className="ok">
            <p>Sealed as "{found.label}"</p>
            <p className="mono">by {found.sealer}</p>
            <p>
              block {found.block}, {new Date(found.time * 1000).toUTCString()}
            </p>
            <ul>
              <li>ML-DSA-87 receipt verified by the chain (pqcVerify precompile): {found.chainVerified ? "yes" : "no"}</li>
              <li>Same receipt verified again in your browser: {found.browserVerified ? "yes" : "no"}</li>
              <li>Signing key is still the one registered for this account: {found.keyStillRegistered ? "yes" : "no, the key was rotated after sealing"}</li>
            </ul>
          </div>
        )}
      </section>

      <section>
        <h2>2. Inspect the proof behind a transaction</h2>
        <p className="hint">Paste a native transaction hash. Window open and key registration hashes from the build are listed in the README.</p>
        <input value={hash} onChange={(e) => setHash(e.target.value)} placeholder="transaction hash" />
        <button onClick={() => void onInspect()}>Check on chain</button>
        {txErr && <p className="bad">{txErr}</p>}
        {proof && (
          <ul className="ok">
            <li>Transaction result code: {proof.code} {proof.code === 0 ? "(success)" : ""}</li>
            <li>Block height: {proof.height}</li>
            <li>Carries the ML-DSA-87 hybrid signature extension: {proof.hasHybridExtension ? "yes" : "no"}</li>
            <li>Validators logged pqc_hybrid_verify as verified: {proof.verified ? "yes" : "no"}</li>
          </ul>
        )}
        {proof && (
          <p>
            <a href={`${EXPLORER}`} target="_blank" rel="noreferrer">
              Open the explorer
            </a>
          </p>
        )}
      </section>

      <footer>Notary contract: <span className="mono">{NOTARY || "not deployed yet"}</span></footer>
    </main>
  );
}

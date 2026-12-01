import { useState } from "react";

const NOTARY = (import.meta.env.VITE_NOTARY_ADDRESS ?? "") as string;
const EXPLORER = "https://explore.qore.network";

async function sha256Hex(buf: ArrayBuffer): Promise<string> {
  const d = await crypto.subtle.digest("SHA-256", buf);
  return Array.from(new Uint8Array(d), (b) => b.toString(16).padStart(2, "0")).join("");
}

// lookup(bytes32) selector
const LOOKUP = "0x" + "bc3b5bf0";

async function lookupDigest(digest: string): Promise<{ sealer: string; block: number; time: number; label: string } | null> {
  const res = await fetch("/evm", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: 1,
      method: "eth_call",
      params: [{ to: NOTARY, data: LOOKUP.slice(0, 10) + digest }, "latest"],
    }),
  });
  const j = (await res.json()) as { result?: string; error?: { message: string } };
  if (j.error || !j.result) throw new Error(j.error?.message ?? "no result from the EVM endpoint");
  const hex = j.result.slice(2);
  const word = (i: number) => hex.slice(i * 64, (i + 1) * 64);
  const sealer = "0x" + word(0).slice(24);
  if (/^0+$/.test(sealer.slice(2))) return null;
  const off = parseInt(word(3), 16) * 2;
  const len = parseInt(hex.slice(off, off + 64), 16);
  const bytes = hex.slice(off + 64, off + 64 + len * 2).match(/.{2}/g) ?? [];
  const label = new TextDecoder().decode(Uint8Array.from(bytes.map((b) => parseInt(b, 16))));
  return { sealer, block: parseInt(word(1), 16), time: parseInt(word(2), 16), label };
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
          Seal a document's fingerprint on a chain whose validators check two signatures on every transaction, one classical and one
          post quantum. Later, anyone can drop the file here and see if it was sealed, by whom and when. Nothing leaves your browser except a 32 byte hash.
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

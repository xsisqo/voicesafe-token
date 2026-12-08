import { getBytes, keccak256 } from "ethers";

/** Diagnostic only: a plausible Solidity CBOR trailer is not proof of provenance. */
function plausibleTrailerStart(bytes: Uint8Array): number | undefined {
  if (bytes.length < 4) return undefined;
  const length = bytes[bytes.length - 2] * 256 + bytes[bytes.length - 1];
  const start = bytes.length - 2 - length;
  if (length === 0 || start <= 0) return undefined;
  // Solidity appends a CBOR map. This intentionally does not parse or trust it.
  if ((bytes[start] & 0xe0) !== 0xa0 || (bytes[start] & 0x1f) === 0) return undefined;
  return start;
}

export function inspectBytecode(chain: string, local: string) {
  const a = getBytes(chain), b = getBytes(local);
  if (!a.length || !b.length) throw new Error("Cannot compare empty bytecode.");
  const chainHash = keccak256(a), localHash = keccak256(b);
  let commonPrefixBytes = 0;
  while (commonPrefixBytes < Math.min(a.length, b.length) &&
         a[commonPrefixBytes] === b[commonPrefixBytes]) commonPrefixBytes++;
  const aStart = plausibleTrailerStart(a), bStart = plausibleTrailerStart(b);
  return {
    exactMatch: a.length === b.length && commonPrefixBytes === a.length,
    chainHash, localHash,
    chainMetadata: standardSolidityMetadata(chain), localMetadata: standardSolidityMetadata(local),
    chainBytes: a.length, localBytes: b.length, commonPrefixBytes,
    plausibleTrailerOnlyDifference: aStart !== undefined && bStart !== undefined &&
      aStart === bStart && commonPrefixBytes >= aStart && chainHash !== localHash
  };
}

/** Recognize only the standard Solidity IPFS + three-byte solc trailer, not arbitrary CBOR. */
export function standardSolidityMetadata(bytecode: string) {
  const match = /a2646970667358221220([0-9a-f]{64})64736f6c6343([0-9a-f]{6})0033$/i.exec(bytecode);
  if (!match || !/^0x(?:[0-9a-f]{2})+$/i.test(bytecode) ||
      (match.index - 2) % 2 !== 0 || match.index <= 2) return undefined;
  const version = match[2].match(/../g)!.map(x => parseInt(x, 16)).join(".");
  return { ipfsMultihashHex: "1220" + match[1].toLowerCase(), solcVersion: version };
}

type EvidenceStatus = "match" | "mismatch" | "unavailable";

/** Each read is independent diagnostic evidence; none is sufficient to clear the gate. */
export async function collectRecordedSnapshotEvidence(input: {
  localRuntime: string;
  readRuntime: () => Promise<string>;
  readMetadata: () => Promise<boolean>;
  readCanonicalReceipt: () => Promise<boolean>;
  readFinalizedSnapshot: () => Promise<boolean>;
}) {
  const [runtime, metadata] = await Promise.allSettled([
    Promise.resolve().then(input.readRuntime).then(code => inspectBytecode(code, input.localRuntime)),
    Promise.resolve().then(input.readMetadata)
  ] as const);
  // Canonical identity must be rechecked after the snapshot's data reads settle.
  const [canonical, snapshot] = await Promise.allSettled([
    Promise.resolve().then(input.readCanonicalReceipt),
    Promise.resolve().then(input.readFinalizedSnapshot)
  ] as const);
  const status = (result: PromiseSettledResult<boolean>): EvidenceStatus =>
    result.status === "rejected" ? "unavailable" : result.value === true ? "match" : "mismatch";
  return {
    runtimeStatus: status(runtime.status === "fulfilled" ?
      { status: "fulfilled", value: runtime.value.exactMatch } : runtime),
    runtimeDiagnostic: runtime.status === "fulfilled" ? runtime.value : undefined,
    metadataStatus: status(metadata),
    canonicalReceiptStatus: status(canonical),
    finalizedSnapshotStatus: status(snapshot)
  };
}

export function requireRecordedSnapshotEvidence(
  creationMatches: boolean,
  evidence: Awaited<ReturnType<typeof collectRecordedSnapshotEvidence>>
): void {
  if (creationMatches !== true || evidence.runtimeStatus !== "match" ||
      evidence.metadataStatus !== "match" || evidence.canonicalReceiptStatus !== "match" ||
      evidence.finalizedSnapshotStatus !== "match")
    throw new Error("Recorded testnet provenance check failed: exact creation=" + creationMatches +
      ", runtime=" + evidence.runtimeStatus + ", metadata=" + evidence.metadataStatus +
      ", canonical receipt=" + evidence.canonicalReceiptStatus +
      ", finalized snapshot=" + evidence.finalizedSnapshotStatus +
      ". Diagnostic trailer hints cannot clear this gate.");
}

/** Read-only corroboration from a second testnet RPC. Never clears the provenance gate. */
export async function corroborateHistoricalReceipt(input: {
  blockNumber: number;
  blockHash: string;
  transactionHash: string;
  readChainId: () => Promise<bigint>;
  readFinalizedNumber: () => Promise<number | null>;
  readBlock: () => Promise<{ number: number; hash: string | null; transactions: readonly string[] } | null>;
}): Promise<"match" | "mismatch" | "unavailable"> {
  try {
    if (await input.readChainId() !== 84532n) return "mismatch";
    const finalized = await input.readFinalizedNumber();
    if (finalized === null || !Number.isSafeInteger(finalized) || finalized < input.blockNumber)
      return "unavailable";
    const block = await input.readBlock();
    if (!block?.hash) return "unavailable";
    if (block.number !== input.blockNumber || block.hash !== input.blockHash ||
        !block.transactions.includes(input.transactionHash)) return "mismatch";
    return "match";
  } catch {
    return "unavailable";
  }
}

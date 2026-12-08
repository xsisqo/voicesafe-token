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
    chainBytes: a.length, localBytes: b.length, commonPrefixBytes,
    plausibleTrailerOnlyDifference: aStart !== undefined && bStart !== undefined &&
      aStart === bStart && commonPrefixBytes >= aStart && chainHash !== localHash
  };
}

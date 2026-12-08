import { getAddress, getCreateAddress, isHexString, keccak256 } from "ethers";

export type VerificationEvidence = {
  chainId: bigint; from: string; nonce: number; address: string;
  hash: string; receipt: null | { hash: string; from: string; to: string | null; contractAddress: string | null; status: number | null; blockNumber: number; blockHash: string };
  canonicalBlockHash: string | null; finalizedBlock: number | null;
  runtimeHash: string; expectedRuntimeHash: string;
  name: string; symbol: string; decimals: bigint; totalSupply: bigint;
};

export function requireFinalizedVerification(e: VerificationEvidence): string {
  const r = e.receipt;
  const from = getAddress(e.from);
  const address = getAddress(e.address);
  if (e.chainId !== 8453n || !Number.isSafeInteger(e.nonce) || e.nonce < 0 ||
      address !== getCreateAddress({from,nonce:e.nonce}) ||
      !isHexString(e.hash,32) || !r || r.hash !== e.hash ||
      r.status !== 1 || r.to !== null || getAddress(r.from) !== from ||
      !r.contractAddress || getAddress(r.contractAddress) !== address ||
      !Number.isSafeInteger(r.blockNumber) || r.blockNumber < 0 ||
      e.finalizedBlock === null || !Number.isSafeInteger(e.finalizedBlock) || e.finalizedBlock < r.blockNumber ||
      !isHexString(r.blockHash,32) || r.blockHash !== e.canonicalBlockHash ||
      !isHexString(e.expectedRuntimeHash,32) || e.runtimeHash !== e.expectedRuntimeHash ||
      e.name !== "VoiceSafe Token" || e.symbol !== "VSAFE" || e.decimals !== 18n ||
      e.totalSupply !== 100_000_000n * 10n ** 18n) {
    throw new Error("Mainnet deployment is not independently verified and finalized.");
  }
  return address;
}

export type CreationEvidence = {
  hash: string; from: string; nonce: number; bytecodeHash: string;
  blockHash: string; blockNumber: number;
  tx: null | { hash: string; from: string; to: string | null; nonce: number;
    chainId: bigint; type: number; value: bigint; data: string;
    blockHash: string | null; blockNumber: number | null };
};

export function requireRecordedCreation(e: CreationEvidence): void {
  const tx = e.tx;
  if (!tx || tx.hash !== e.hash || getAddress(tx.from) !== getAddress(e.from) ||
      tx.to !== null || tx.nonce !== e.nonce || tx.chainId !== 8453n ||
      tx.type !== 2 || tx.value !== 0n || tx.blockHash !== e.blockHash ||
      tx.blockNumber !== e.blockNumber || keccak256(tx.data) !== e.bytecodeHash) {
    throw new Error("Recorded mainnet creation transaction does not match canonical receipt and signed plan.");
  }
}

type VerificationBlock = { number: number; hash: string | null; transactions: readonly string[] };
type FinalizedSnapshot = { number: number; hash: string | null };

/** A receipt and a transaction lookup must also be corroborated by the canonical block. */
export function requireVerificationBlock(
  expected: { number: number; hash: string; transactionHash: string },
  block: VerificationBlock | null
): void {
  if (!Number.isSafeInteger(expected.number) || expected.number < 0 ||
      !isHexString(expected.hash,32) || !isHexString(expected.transactionHash,32) ||
      !block || block.number !== expected.number || block.hash !== expected.hash ||
      !block.transactions.includes(expected.transactionHash)) {
    throw new Error("Recorded creation is not included in the canonical receipt block.");
  }
}

/** Re-read the same height, not the moving finalized tag, after state inspection. */
export function requireStableVerificationSnapshot(
  before: FinalizedSnapshot, after: FinalizedSnapshot | null, receiptNumber: number
): void {
  if (!Number.isSafeInteger(receiptNumber) || receiptNumber < 0 ||
      !Number.isSafeInteger(before.number) || before.number < receiptNumber ||
      !before.hash || !isHexString(before.hash,32) ||
      !after || after.number !== before.number || after.hash !== before.hash) {
    throw new Error("Finalized verification snapshot changed or unavailable.");
  }
}

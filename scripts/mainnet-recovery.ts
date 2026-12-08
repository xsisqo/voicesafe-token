import { getAddress, keccak256 } from "ethers";

type BlockIdentity = { number: number; hash: string | null };
type ObservedCreation = {
  hash: string; from: string; to: string | null; nonce: number; chainId: bigint;
  type: number; value: bigint; data: string; blockHash: string | null; blockNumber: number | null;
};

/** A hash lookup alone is not sufficient evidence of the recorded creation. */
export function requireRecoveryTransaction(expected: {
  hash: string; from: string; nonce: number; bytecodeHash: string;
}, observed: ObservedCreation | null, receipt: BlockIdentity | null): void {
  if (!observed) {
    if (receipt) throw new Error("Missing observed creation for receipt.");
    return;
  }
  if (observed.hash !== expected.hash || getAddress(observed.from) !== getAddress(expected.from) ||
      observed.to !== null || observed.nonce !== expected.nonce || observed.chainId !== 8453n ||
      observed.type !== 2 || observed.value !== 0n || keccak256(observed.data) !== expected.bytecodeHash ||
      observed.blockHash !== (receipt?.hash ?? null) ||
      observed.blockNumber !== (receipt?.number ?? null)) {
    throw new Error("Observed creation does not match local record and receipt.");
  }
}

/** Require the same finalized snapshot after the historical reads. */
export function stableRecoveryFinality(before: BlockIdentity | null, after: BlockIdentity | null): number | null {
  if (!before) return null;
  if (!before.hash || !after || before.hash !== after.hash || before.number !== after.number ||
      !Number.isSafeInteger(before.number) || before.number < 0) throw new Error("Finalized recovery snapshot changed or unavailable.");
  return before.number;
}

export type RecoveryStatus = "finalized" | "mined-await-finality" | "failed-receipt" | "inconsistent-chain-state" | "pending" | "nonce-consumed-or-replaced" | "not-observed";
export function classifyRecovery(input: {
  nonce: number; latestNonce: number; pendingNonce: number;
  codeMatches: boolean; hasCode: boolean; knownTransaction: boolean;
  receipt: null | {status:number|null; addressMatches:boolean; blockNumber:number; canonical:boolean; identityMatches:boolean};
  finalizedBlock: number | null;
}): RecoveryStatus {
  if (![input.nonce,input.latestNonce,input.pendingNonce].every(n=>Number.isSafeInteger(n) && n>=0) ||
      input.pendingNonce < input.latestNonce || (input.codeMatches && !input.hasCode)) return "inconsistent-chain-state";
  if (input.receipt) {
    if (!input.receipt.canonical || !input.receipt.identityMatches || !Number.isSafeInteger(input.receipt.blockNumber) || input.receipt.blockNumber < 0) return "inconsistent-chain-state";
    if (input.receipt.status === 0) return input.hasCode || input.latestNonce <= input.nonce ? "inconsistent-chain-state" : "failed-receipt";
    if (input.receipt.status !== 1 || !input.receipt.addressMatches || !input.codeMatches || input.latestNonce <= input.nonce) return "inconsistent-chain-state";
    return input.finalizedBlock !== null && Number.isSafeInteger(input.finalizedBlock) && input.finalizedBlock >= input.receipt.blockNumber ? "finalized" : "mined-await-finality";
  }
  if (input.hasCode) return "inconsistent-chain-state";
  if (input.latestNonce > input.nonce) return "nonce-consumed-or-replaced";
  if (input.knownTransaction) return "pending";
  if (input.pendingNonce > input.nonce) return "nonce-consumed-or-replaced";
  return "not-observed"; // This is not proof that the transaction was never broadcast.
}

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
    if (input.receipt.status === 0) return input.hasCode ? "inconsistent-chain-state" : "failed-receipt";
    if (input.receipt.status !== 1 || !input.receipt.addressMatches || !input.codeMatches || input.latestNonce <= input.nonce) return "inconsistent-chain-state";
    return input.finalizedBlock !== null && Number.isSafeInteger(input.finalizedBlock) && input.finalizedBlock >= input.receipt.blockNumber ? "finalized" : "mined-await-finality";
  }
  if (input.hasCode) return "inconsistent-chain-state";
  if (input.latestNonce > input.nonce) return "nonce-consumed-or-replaced";
  if (input.knownTransaction) return "pending";
  if (input.pendingNonce > input.nonce) return "nonce-consumed-or-replaced";
  return "not-observed"; // This is not proof that the transaction was never broadcast.
}

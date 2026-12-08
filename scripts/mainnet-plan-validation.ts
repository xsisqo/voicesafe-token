import { getAddress, getCreateAddress } from "ethers";

export function validateMainnetPlan(value: unknown, expected: { from: string; nonce: number; bytecodeHash: string; now: number }): void {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("Invalid plan.");
  const p = value as Record<string, unknown>;
  if (p.chainId !== 8453 || p.status !== "unsigned-plan-only") throw new Error("Invalid chain or plan status.");
  if (typeof p.from !== "string" || getAddress(p.from) !== getAddress(expected.from)) throw new Error("Signer mismatch.");
  if (!Number.isSafeInteger(p.nonce) || p.nonce !== expected.nonce || expected.nonce < 0) throw new Error("Nonce changed.");
  if (p.bytecodeHash !== expected.bytecodeHash) throw new Error("Bytecode changed.");
  if (p.predictedAddress !== getCreateAddress({from: expected.from, nonce: expected.nonce})) throw new Error("Address mismatch.");
  if (typeof p.createdAt !== "string") throw new Error("Missing timestamp.");
  const age = expected.now - Date.parse(p.createdAt);
  if (!Number.isFinite(age) || age < 0 || age > 30 * 60 * 1000) throw new Error("Plan expired.");
}

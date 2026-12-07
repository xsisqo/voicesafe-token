import assert from "node:assert/strict";
import { describe, it } from "mocha";
import { getCreateAddress } from "ethers";
import { validateMainnetPlan } from "../scripts/mainnet-plan-validation.js";

describe("Mainnet plan validation", () => {
  const from = "0x0000000000000000000000000000000000000001";
  const nonce = 3;
  const now = Date.parse("2026-07-14T12:00:00.000Z");
  const bytecodeHash = "0x" + "ab".repeat(32);
  const expected = { from, nonce, now, bytecodeHash };
  const plan = { chainId: 8453, status: "unsigned-plan-only", from, nonce, bytecodeHash, predictedAddress: getCreateAddress({from, nonce}), createdAt: new Date(now).toISOString() };
  it("accepts a matching current plan", () => assert.doesNotThrow(() => validateMainnetPlan(plan, expected)));
  for (const [label, patch] of Object.entries({
    wrongChain: {chainId: 84532},
    wrongStatus: {status: "broadcast"},
    wrongSigner: {from: "0x0000000000000000000000000000000000000002"},
    changedNonce: {nonce: 4},
    changedBytecode: {bytecodeHash: "0x" + "cd".repeat(32)},
    wrongAddress: {predictedAddress: from},
    expired: {createdAt: new Date(now - 1800001).toISOString()},
    future: {createdAt: new Date(now + 1).toISOString()},
    invalidTimestamp: {createdAt: "invalid"}
  })) {
    it("rejects " + label, () => assert.throws(() => validateMainnetPlan({...plan, ...patch}, expected)));
  }
  it("rejects missing plan", () => assert.throws(() => validateMainnetPlan(null, expected)));
});

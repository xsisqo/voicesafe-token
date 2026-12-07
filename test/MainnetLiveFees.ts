import assert from "node:assert/strict";
import { describe, it } from "mocha";
import { estimateFullMainnetFees } from "../scripts/mainnet-live-fees.js";
const input = {data:"0x60006000", nonce: 2, estimatedGas:100n, maxFeePerGas:10n, maxPriorityFeePerGas:1n, balance:2000n, approvedMaximum:2000n};
const oracle = {l1: async (_size: bigint) => 100n, operator: async (_gas: bigint) => 50n};
describe("Full Base mainnet fee estimate", () => {
  it("uses unsigned creation transaction size and padded gas limit", async () => {
    const quote = await estimateFullMainnetFees(input, {
      l1: async size => {assert.ok(size > 4n); return 100n;},
      operator: async gas => {assert.equal(gas,120n); return 50n;}
    });
    assert.equal(quote.transaction.chainId,8453n);
    assert.equal(quote.transaction.to,null);
    assert.equal(quote.transaction.signature,null);
    assert.equal(quote.execution,1200n);
    assert.equal(quote.buffered,1620n);
  });
  it("rejects cap exceeded by additional fees", async () => {
    await assert.rejects(estimateFullMainnetFees({...input,approvedMaximum:1600n},oracle));
  });
  it("rejects unavailable oracle", async () => {
    await assert.rejects(estimateFullMainnetFees(input,{...oracle,l1: async () => {throw new Error("RPC unavailable");}}));
  });
  it("rejects invalid fee fields", async () => {
    await assert.rejects(estimateFullMainnetFees({...input,maxPriorityFeePerGas:11n},oracle));
  });
  it("accepts explicitly returned zero operator fee", async () => {
    const quote = await estimateFullMainnetFees(input,{...oracle,operator: async () => 0n});
    assert.equal(quote.operator,0n);
  });
});

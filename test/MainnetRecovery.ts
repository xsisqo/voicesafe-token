import assert from "node:assert/strict";
import { describe,it } from "mocha";
import { keccak256 } from "ethers";
import { classifyRecovery, requireRecoveryTransaction, stableRecoveryFinality } from "../scripts/mainnet-recovery.js";
const base = {nonce:2,latestNonce:2,pendingNonce:2,codeMatches:false,hasCode:false,knownTransaction:false,receipt:null,finalizedBlock:null};
describe("Read-only mainnet recovery",()=>{
  it("does not interpret missing receipt as permission to retry",()=>assert.equal(classifyRecovery(base),"not-observed"));
  it("identifies pending transaction",()=>assert.equal(classifyRecovery({...base,knownTransaction:true,pendingNonce:3}),"pending"));
  it("identifies consumed or replaced nonce",()=>assert.equal(classifyRecovery({...base,latestNonce:3,pendingNonce:3}),"nonce-consumed-or-replaced"));
  it("flags unexpected code without receipt",()=>assert.equal(classifyRecovery({...base,hasCode:true}),"inconsistent-chain-state"));
  it("recognizes failed receipt",()=>assert.equal(classifyRecovery({...base,latestNonce:3,pendingNonce:3,receipt:{status:0,addressMatches:false,blockNumber:10,canonical:true,identityMatches:true}}),"failed-receipt"));
  it("requires matching runtime code and address",()=>assert.equal(classifyRecovery({...base,receipt:{status:1,addressMatches:true,blockNumber:10,canonical:true,identityMatches:true}}),"inconsistent-chain-state"));
  it("waits for finality",()=>assert.equal(classifyRecovery({...base,latestNonce:3,pendingNonce:3,hasCode:true,codeMatches:true,receipt:{status:1,addressMatches:true,blockNumber:10,canonical:true,identityMatches:true},finalizedBlock:9}),"mined-await-finality"));
  it("recognizes finalized matching deployment",()=>assert.equal(classifyRecovery({...base,latestNonce:3,pendingNonce:3,hasCode:true,codeMatches:true,receipt:{status:1,addressMatches:true,blockNumber:10,canonical:true,identityMatches:true},finalizedBlock:10}),"finalized"));
  it("rejects orphaned receipts even when the finalized height has passed",()=>assert.equal(classifyRecovery({...base,latestNonce:3,pendingNonce:3,hasCode:true,codeMatches:true,receipt:{status:1,addressMatches:true,blockNumber:10,canonical:false,identityMatches:true},finalizedBlock:20}),"inconsistent-chain-state"));
  it("rejects a receipt for a different transaction",()=>assert.equal(classifyRecovery({...base,latestNonce:3,pendingNonce:3,hasCode:true,codeMatches:true,receipt:{status:1,addressMatches:true,blockNumber:10,canonical:true,identityMatches:false},finalizedBlock:20}),"inconsistent-chain-state"));
  it("rejects noncanonical failure receipts",()=>assert.equal(classifyRecovery({...base,receipt:{status:0,addressMatches:false,blockNumber:10,canonical:false,identityMatches:true}}),"inconsistent-chain-state"));
  it("rejects malformed or contradictory nonce state",()=>{
    for (const patch of [{latestNonce:NaN},{nonce:-1},{pendingNonce:1},{latestNonce:3,pendingNonce:2},{codeMatches:true}]) assert.equal(classifyRecovery({...base,...patch}),"inconsistent-chain-state");
  });
  it("rejects a successful receipt without a consumed deployer nonce",()=>assert.equal(classifyRecovery({...base,hasCode:true,codeMatches:true,receipt:{status:1,addressMatches:true,blockNumber:10,canonical:true,identityMatches:true},finalizedBlock:20}),"inconsistent-chain-state"));
  it("does not finalize on malformed finality height",()=>assert.equal(classifyRecovery({...base,latestNonce:3,pendingNonce:3,hasCode:true,codeMatches:true,receipt:{status:1,addressMatches:true,blockNumber:10,canonical:true,identityMatches:true},finalizedBlock:Infinity}),"mined-await-finality"));
});

describe("Recovery evidence consistency", () => {
  const hash = "0x" + "12".repeat(32);
  const from = "0x" + "34".repeat(20);
  const blockHash = "0x" + "56".repeat(32);
  const data = "0x6000";
  const expected = {hash, from, nonce:2, bytecodeHash:keccak256(data)};
  const pending = {hash, from, nonce:2, chainId:8453n, type:2, value:0n, to:null, data, blockHash:null, blockNumber:null};
  const receipt = {number:10, hash:blockHash};
  const mined = {...pending, blockHash, blockNumber:10};
  it("accepts absence of both transaction and receipt", () => requireRecoveryTransaction(expected,null,null));
  it("accepts exact pending and mined creation evidence", () => {
    requireRecoveryTransaction(expected,pending,null);
    requireRecoveryTransaction(expected,mined,receipt);
  });
  it("rejects a receipt without its creation transaction", () => assert.throws(() => requireRecoveryTransaction(expected,null,receipt)));
  it("rejects incorrect transaction identity, chain, value, nonce and bytecode", () => {
    for (const patch of [{hash:blockHash},{from:"0x"+"78".repeat(20)},{nonce:3},{chainId:84532n},{type:0},{value:1n},{to:from},{data:"0x6001"}]) {
      assert.throws(() => requireRecoveryTransaction(expected,{...pending,...patch},null));
    }
  });
  it("rejects inconsistent pending or mined block evidence", () => {
    assert.throws(() => requireRecoveryTransaction(expected,pending,receipt));
    assert.throws(() => requireRecoveryTransaction(expected,mined,null));
    assert.throws(() => requireRecoveryTransaction(expected,{...mined,blockNumber:11},receipt));
    assert.throws(() => requireRecoveryTransaction(expected,{...mined,blockHash:hash},receipt));
  });
  it("requires unchanged finalized block identity and permits unavailable initial finality", () => {
    assert.equal(stableRecoveryFinality(null,null),null);
    assert.equal(stableRecoveryFinality(receipt,receipt),10);
    for (const after of [null,{...receipt,hash:null},{...receipt,hash},{...receipt,number:11}]) {
      assert.throws(() => stableRecoveryFinality(receipt,after));
    }
  });
  it("rejects a failed receipt without a consumed deployer nonce", () => {
    assert.equal(classifyRecovery({...base,receipt:{status:0,addressMatches:false,blockNumber:10,canonical:true,identityMatches:true}}),"inconsistent-chain-state");
  });
});

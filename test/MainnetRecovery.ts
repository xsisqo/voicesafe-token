import assert from "node:assert/strict";
import { describe,it } from "mocha";
import { classifyRecovery } from "../scripts/mainnet-recovery.js";
const base = {nonce:2,latestNonce:2,pendingNonce:2,codeMatches:false,hasCode:false,knownTransaction:false,receipt:null,finalizedBlock:null};
describe("Read-only mainnet recovery",()=>{
  it("does not interpret missing receipt as permission to retry",()=>assert.equal(classifyRecovery(base),"not-observed"));
  it("identifies pending transaction",()=>assert.equal(classifyRecovery({...base,knownTransaction:true,pendingNonce:3}),"pending"));
  it("identifies consumed or replaced nonce",()=>assert.equal(classifyRecovery({...base,latestNonce:3,pendingNonce:3}),"nonce-consumed-or-replaced"));
  it("flags unexpected code without receipt",()=>assert.equal(classifyRecovery({...base,hasCode:true}),"inconsistent-chain-state"));
  it("recognizes failed receipt",()=>assert.equal(classifyRecovery({...base,receipt:{status:0,addressMatches:false,blockNumber:10,canonical:true,identityMatches:true}}),"failed-receipt"));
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

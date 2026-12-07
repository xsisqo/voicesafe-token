import assert from "node:assert/strict";
import { describe,it } from "mocha";
import { classifyRecovery } from "../scripts/mainnet-recovery.js";
const base = {nonce:2,latestNonce:2,pendingNonce:2,codeMatches:false,hasCode:false,knownTransaction:false,receipt:null,finalizedBlock:null};
describe("Read-only mainnet recovery",()=>{
  it("does not interpret missing receipt as permission to retry",()=>assert.equal(classifyRecovery(base),"not-observed"));
  it("identifies pending transaction",()=>assert.equal(classifyRecovery({...base,knownTransaction:true,pendingNonce:3}),"pending"));
  it("identifies consumed or replaced nonce",()=>assert.equal(classifyRecovery({...base,latestNonce:3}),"nonce-consumed-or-replaced"));
  it("flags unexpected code without receipt",()=>assert.equal(classifyRecovery({...base,hasCode:true}),"inconsistent-chain-state"));
  it("recognizes failed receipt",()=>assert.equal(classifyRecovery({...base,receipt:{status:0,addressMatches:false,blockNumber:10}}),"failed-receipt"));
  it("requires matching runtime code and address",()=>assert.equal(classifyRecovery({...base,receipt:{status:1,addressMatches:true,blockNumber:10}}),"inconsistent-chain-state"));
  it("waits for finality",()=>assert.equal(classifyRecovery({...base,hasCode:true,codeMatches:true,receipt:{status:1,addressMatches:true,blockNumber:10},finalizedBlock:9}),"mined-await-finality"));
  it("recognizes finalized matching deployment",()=>assert.equal(classifyRecovery({...base,hasCode:true,codeMatches:true,receipt:{status:1,addressMatches:true,blockNumber:10},finalizedBlock:10}),"finalized"));
});

import assert from "node:assert/strict";
import { describe,it } from "mocha";
import { getCreateAddress, keccak256 } from "ethers";
import { requireFinalizedVerification, requireRecordedCreation, requireVerificationBlock, requireStableVerificationSnapshot, type CreationEvidence, type VerificationEvidence } from "../scripts/mainnet-verification.js";
const from = "0x0000000000000000000000000000000000000001";
const address = getCreateAddress({from,nonce:2});
const hash = "0x"+"ab".repeat(32);
const blockHash = "0x"+"cd".repeat(32);
const runtimeHash = "0x"+"ef".repeat(32);
const receipt = {hash,from,to:null,contractAddress:address,status:1,blockNumber:20,blockHash};
const good:VerificationEvidence = {chainId:8453n,from,nonce:2,address,hash,receipt,canonicalBlockHash:blockHash,finalizedBlock:21,runtimeHash,expectedRuntimeHash:runtimeHash,name:"VoiceSafe Token",symbol:"VSAFE",decimals:18n,totalSupply:100_000_000n*10n**18n};
describe("Mainnet explorer verification gate",()=>{
  it("accepts only matching finalized deployment",()=>assert.equal(requireFinalizedVerification(good),address));
  for (const [label,patch] of Object.entries({
    wrongChain:{chainId:84532n}, missingReceipt:{receipt:null}, reverted:{receipt:{...receipt,status:0}},
    notCreation:{receipt:{...receipt,to:address}}, wrongHash:{receipt:{...receipt,hash:blockHash}}, wrongAddress:{receipt:{...receipt,contractAddress:from}},
    wrongNonce:{nonce:3}, unfinalized:{finalizedBlock:19}, missingFinality:{finalizedBlock:null},
    noncanonical:{canonicalBlockHash:hash}, wrongCode:{runtimeHash:hash},
    wrongSupply:{totalSupply:1n}, wrongSymbol:{symbol:"OTHER"}, wrongDecimals:{decimals:6n},
    wrongName:{name:"Other"}
  })) it("rejects "+label,()=>assert.throws(()=>requireFinalizedVerification({...good,...patch})));
});

describe("Independent mainnet creation evidence",()=>{
  const data = "0x6000";
  const tx = {hash,from,to:null,nonce:2,chainId:8453n,type:2,value:0n,data,blockHash,blockNumber:20};
  const evidence: CreationEvidence = {hash,from,nonce:2,bytecodeHash:keccak256(data),blockHash,blockNumber:20,tx};
  it("accepts matching creation evidence",()=>assert.doesNotThrow(()=>requireRecordedCreation(evidence)));
  it("rejects a missing transaction",()=>assert.throws(()=>requireRecordedCreation({...evidence,tx:null})));
  for (const [label,patch] of Object.entries({
    wrongHash:{hash:blockHash}, wrongChain:{chainId:84532n}, wrongSender:{from:address},
    wrongNonce:{nonce:3}, notCreation:{to:address}, wrongType:{type:0}, nonzeroValue:{value:1n},
    wrongData:{data:"0x6001"}, wrongBlockHash:{blockHash:hash}, wrongBlockNumber:{blockNumber:21}
  })) it("rejects "+label,()=>assert.throws(()=>requireRecordedCreation({...evidence,tx:{...tx,...patch}})));
});

describe("Canonical explorer block and snapshot evidence",()=>{
  const expected = {number:20,hash:blockHash,transactionHash:hash};
  const block = {number:20,hash:blockHash,transactions:[hash]};
  it("accepts canonical inclusion",()=>assert.doesNotThrow(()=>requireVerificationBlock(expected,block)));
  for (const [label, candidate] of Object.entries({
    missing:null, wrongNumber:{...block,number:21}, wrongHash:{...block,hash},
    missingTransaction:{...block,transactions:[]}, nullHash:{...block,hash:null}
  })) it("rejects block "+label,()=>assert.throws(()=>requireVerificationBlock(expected,candidate)));
  const snapshot = {number:21,hash:blockHash};
  it("accepts a stable finalized snapshot",()=>assert.doesNotThrow(()=>requireStableVerificationSnapshot(snapshot,snapshot,20)));
  for (const [label, candidate] of Object.entries({
    missing:null, wrongNumber:{...snapshot,number:22}, wrongHash:{...snapshot,hash}, nullHash:{...snapshot,hash:null}
  })) it("rejects snapshot "+label,()=>assert.throws(()=>requireStableVerificationSnapshot(snapshot,candidate,20)));
  it("rejects a snapshot below receipt height",()=>assert.throws(()=>requireStableVerificationSnapshot(snapshot,snapshot,22)));
  it("rejects a malformed snapshot hash",()=>assert.throws(()=>requireStableVerificationSnapshot({...snapshot,hash:"0x00"},{...snapshot,hash:"0x00"},20)));
});

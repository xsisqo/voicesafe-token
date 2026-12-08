import assert from "node:assert/strict";
import { describe,it } from "mocha";
import { getCreateAddress } from "ethers";
import { requireFinalizedVerification, type VerificationEvidence } from "../scripts/mainnet-verification.js";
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

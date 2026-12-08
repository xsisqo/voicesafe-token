import assert from "node:assert/strict";
import { describe,it } from "mocha";
import { mkdtemp,readFile,rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Wallet,getCreateAddress,keccak256 } from "ethers";
import { estimateFullMainnetFees } from "../scripts/mainnet-live-fees.js";
import { prepareApprovedTransaction,signApprovedTransaction } from "../scripts/mainnet-signing.js";
import { reserveSigningState,writeSigningRecord,readSigningRecord } from "../scripts/mainnet-local-state.js";
import { classifyRecovery } from "../scripts/mainnet-recovery.js";

describe("Mainnet workflow rehearsal (offline, no real signatures or RPC)",()=>{
  it("carries the exact clean-build bytecode and approved hash through recovery",async function(){
    if(process.platform==="win32") this.skip();
    const root=await mkdtemp(join(tmpdir(),"vsafe-rehearsal-"));
    const dir=join(root,"local");
    try {
      // Public deterministic test key; never fund or use on any live chain.
      const wallet=new Wallet("0x"+"01".repeat(32));
      const artifact=JSON.parse(await readFile("artifacts/contracts/VoiceSafeToken.sol/VoiceSafeToken.json","utf8"));
      const data:string=artifact.bytecode;
      const from=wallet.address,nonce=7,now=Date.now();
      const predictedAddress=getCreateAddress({from,nonce});
      const oracle={l1:async (_:bigint)=>100n,operator:async (_:bigint)=>50n};
      const feeInput={data,nonce,estimatedGas:2_000_000n,maxFeePerGas:10n,maxPriorityFeePerGas:1n,balance:100_000_000n,approvedMaximum:100_000_000n};
      const quote=await estimateFullMainnetFees(feeInput,oracle);
      const plan={chainId:8453,status:"unsigned-plan-only",from,nonce,predictedAddress,bytecodeHash:keccak256(data),createdAt:new Date(now).toISOString(),
        approvedMaximumWei:feeInput.approvedMaximum.toString(),estimatedExecutionGas:feeInput.estimatedGas.toString(),
        executionWei:quote.execution.toString(),l1DataWei:quote.l1Data.toString(),operatorWei:quote.operator.toString(),estimatedBudgetWei:quote.buffered.toString(),
        gasLimit:quote.gasLimit.toString(),maxFeePerGas:"10",maxPriorityFeePerGas:"1",unsignedTransactionHash:quote.transaction.unsignedHash};
      const input={...feeInput,from,now,approvedHash:plan.unsignedTransactionHash,currentMaxFeePerGas:10n,currentPriorityFee:1n};
      await assert.rejects(prepareApprovedTransaction(plan,{...input,nonce:nonce+1},oracle));
      const {transaction: approved, buffered}=await prepareApprovedTransaction(plan,input,oracle);
      assert.equal(buffered,quote.buffered);
      await reserveSigningState(dir);
      const signed=await signApprovedTransaction(wallet,approved,from);
      await writeSigningRecord({status:"signed-only-not-broadcast",raw:signed.raw,hash:signed.hash,unsignedHash:approved.unsignedHash,from,predictedAddress,bytecodeHash:plan.bytecodeHash},dir);
      const recovered=await readSigningRecord(dir);
      assert.equal(recovered.hash,signed.hash);
      assert.equal(recovered.tx.unsignedHash,plan.unsignedTransactionHash);
      assert.equal(recovered.bytecodeHash,keccak256(data));
      await assert.rejects(reserveSigningState(dir));
      const evidence={nonce,latestNonce:nonce,pendingNonce:nonce,codeMatches:false,hasCode:false,knownTransaction:false,receipt:null,finalizedBlock:100};
      assert.equal(classifyRecovery(evidence),"not-observed");
      assert.equal(classifyRecovery({...evidence,latestNonce:nonce+1,pendingNonce:nonce+1}),"nonce-consumed-or-replaced");
      const receipt={status:1,addressMatches:true,blockNumber:101,canonical:true,identityMatches:true};
      const mined={...evidence,latestNonce:nonce+1,pendingNonce:nonce+1,hasCode:true,codeMatches:true,receipt};
      assert.equal(classifyRecovery(mined),"mined-await-finality");
      assert.equal(classifyRecovery({...mined,finalizedBlock:101}),"finalized");
      assert.equal(classifyRecovery({...mined,receipt:{...receipt,canonical:false},finalizedBlock:101}),"inconsistent-chain-state");
    } finally {await rm(root,{recursive:true,force:true});}
  });
});

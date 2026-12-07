import assert from "node:assert/strict";
import { describe,it } from "mocha";
import { mkdtemp,rm,chmod } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Wallet,Transaction,keccak256,getCreateAddress } from "ethers";
import { reserveSigningState,writeSigningRecord,readSigningRecord,parseSigningRecord } from "../scripts/mainnet-local-state.js";
async function fixture() {
  const wallet = new Wallet("0x"+"01".repeat(32)); // test-only
  const data = "0x60006000";
  const raw = await wallet.signTransaction({type:2,chainId:8453n,nonce:0,gasLimit:120n,maxFeePerGas:10n,maxPriorityFeePerGas:1n,data,value:0n});
  const tx = Transaction.from(raw);
  return {status:"signed-only-not-broadcast",raw,hash:tx.hash!,unsignedHash:tx.unsignedHash,from:wallet.address,predictedAddress:getCreateAddress({from:wallet.address,nonce:0}),bytecodeHash:keccak256(data)};
}
describe("Private mainnet journal",()=>{
  it("rejects tampered transaction hash",async()=>{
    const r=await fixture();
    assert.throws(()=>parseSigningRecord({...r,hash:"0x"+"ff".repeat(32)}));
  });
  it("reserves once and never overwrites a signed record",async function(){
    if(process.platform==="win32") this.skip();
    const root=await mkdtemp(join(tmpdir(),"vsafe-state-"));
    const dir=join(root,"local");
    try {
      await reserveSigningState(dir);
      await assert.rejects(reserveSigningState(dir));
      const r=await fixture();
      await writeSigningRecord(r,dir);
      assert.equal((await readSigningRecord(dir)).hash,r.hash);
      await assert.rejects(writeSigningRecord(r,dir));
      await chmod(join(dir,"signed.json"),0o644);
      await assert.rejects(readSigningRecord(dir));
    } finally {await rm(root,{recursive:true,force:true});}
  });
  it("does not recover a partially created state as an empty plan",async function(){
    if(process.platform==="win32") this.skip();
    const root=await mkdtemp(join(tmpdir(),"vsafe-state-"));
    const dir=join(root,"local");
    try {await reserveSigningState(dir);await assert.rejects(readSigningRecord(dir));await assert.rejects(reserveSigningState(dir));}
    finally {await rm(root,{recursive:true,force:true});}
  });
});

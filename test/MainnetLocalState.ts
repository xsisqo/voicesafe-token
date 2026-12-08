import assert from "node:assert/strict";
import { describe,it } from "mocha";
import { mkdtemp,rm,chmod,symlink,link,unlink,writeFile,mkdir } from "node:fs/promises";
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
  it("rejects symlinked state and journal paths",async function(){
    if(process.platform==="win32") this.skip();
    const root=await mkdtemp(join(tmpdir(),"vsafe-state-"));
    const dir=join(root,"local"), alias=join(root,"alias");
    try {
      await reserveSigningState(dir);
      await writeSigningRecord(await fixture(),dir);
      await symlink(dir,alias,"dir");
      await assert.rejects(readSigningRecord(alias));
      const target=join(root,"original.json");
      await writeFile(target,JSON.stringify(await fixture()),{mode:0o600});
      await unlink(join(dir,"signed.json"));
      await symlink(target,join(dir,"signed.json"));
      await assert.rejects(readSigningRecord(dir));
      await assert.rejects(writeSigningRecord(await fixture(),dir));
    } finally {await rm(root,{recursive:true,force:true});}
  });
  it("rejects hard-linked, oversized and truncated journal files",async function(){
    if(process.platform==="win32") this.skip();
    const root=await mkdtemp(join(tmpdir(),"vsafe-state-"));
    const dir=join(root,"local"), file=join(dir,"signed.json");
    try {
      await reserveSigningState(dir);
      await writeSigningRecord(await fixture(),dir);
      const alias=join(root,"copy");
      await link(file,alias);
      await assert.rejects(readSigningRecord(dir));
      await unlink(alias);
      await writeFile(file,Buffer.alloc(1024*1024+1));
      await assert.rejects(readSigningRecord(dir));
      await writeFile(file,"{");
      await assert.rejects(readSigningRecord(dir));
      await assert.rejects(reserveSigningState(dir));
    } finally {await rm(root,{recursive:true,force:true});}
  });
  it("rejects writable or symlinked parents",async function(){
    if(process.platform==="win32") this.skip();
    const root=await mkdtemp(join(tmpdir(),"vsafe-state-"));
    const parent=join(root,"parent"),alias=join(root,"alias");
    try {
      await mkdir(parent,{mode:0o700});
      await chmod(parent,0o777);
      await assert.rejects(reserveSigningState(join(parent,"local")));
      await chmod(parent,0o700);
      await symlink(parent,alias,"dir");
      await assert.rejects(reserveSigningState(join(alias,"local")));
      await reserveSigningState(join(parent,"local"));
      await chmod(parent,0o777);
      await assert.rejects(writeSigningRecord(await fixture(),join(parent,"local")));
    } finally {await rm(root,{recursive:true,force:true});}
  });
});

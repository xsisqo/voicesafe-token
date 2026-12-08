import assert from "node:assert/strict";
import { describe,it } from "mocha";
import { mkdtemp,rm,chmod,symlink,link,unlink,writeFile,mkdir,stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { readMainnetPlan,writeMainnetPlan } from "../scripts/mainnet-local-state.js";

async function withPlan(fn:(path:string,root:string)=>Promise<void>) {
  const root=await mkdtemp(join(tmpdir(),"vsafe-plan-"));
  try { await fn(join(root,"plan.json"),root); }
  finally { await rm(root,{recursive:true,force:true}); }
}
describe("Private unsigned plan file",()=>{
  it("writes exclusively and reads exact private JSON",async function(){
    if(process.platform==="win32") this.skip();
    await withPlan(async path=>{
      const plan={status:"unsigned-plan-only",nonce:3};
      await writeMainnetPlan(plan,path);
      assert.equal((await stat(path)).mode & 0o777,0o600);
      assert.deepEqual(await readMainnetPlan(path),plan);
      await assert.rejects(writeMainnetPlan({nonce:4},path));
      assert.deepEqual(await readMainnetPlan(path),plan);
    });
  });
  it("rejects readable or writable-by-others plans",async function(){
    if(process.platform==="win32") this.skip();
    await withPlan(async path=>{
      await writeMainnetPlan({},path);
      await chmod(path,0o644);
      await assert.rejects(readMainnetPlan(path));
      await chmod(path,0o622);
      await assert.rejects(readMainnetPlan(path));
    });
  });
  it("rejects symlinks for both reading and creation",async function(){
    if(process.platform==="win32") this.skip();
    await withPlan(async (path,root)=>{
      const target=join(root,"target");
      await writeMainnetPlan({},target);
      await symlink(target,path);
      await assert.rejects(readMainnetPlan(path));
      await assert.rejects(writeMainnetPlan({},path));
    });
  });
  it("rejects hard-linked files",async function(){
    if(process.platform==="win32") this.skip();
    await withPlan(async (path,root)=>{
      await writeMainnetPlan({},path);
      await link(path,join(root,"alias"));
      await assert.rejects(readMainnetPlan(path));
    });
  });
  it("rejects unsafe parent directories",async function(){
    if(process.platform==="win32") this.skip();
    await withPlan(async (path,root)=>{
      await writeMainnetPlan({},path);
      await chmod(root,0o777);
      await assert.rejects(readMainnetPlan(path));
      await assert.rejects(writeMainnetPlan({},join(root,"another")));
      await chmod(root,0o700);
      const dir=join(root,"dir"),alias=join(root,"alias");
      await mkdir(dir,{mode:0o700});
      await writeMainnetPlan({},join(dir,"plan"));
      await symlink(dir,alias,"dir");
      await assert.rejects(readMainnetPlan(join(alias,"plan")));
      await assert.rejects(writeMainnetPlan({},join(alias,"another")));
    });
  });
  it("rejects oversized, empty and partial plan files",async function(){
    if(process.platform==="win32") this.skip();
    await withPlan(async path=>{
      await assert.rejects(writeMainnetPlan({data:"x".repeat(1024*1024)},path));
      await writeMainnetPlan({},path);
      await writeFile(path,Buffer.alloc(1024*1024+1));
      await assert.rejects(readMainnetPlan(path));
      await writeFile(path,"");
      await assert.rejects(readMainnetPlan(path));
      await writeFile(path,"{");
      await assert.rejects(readMainnetPlan(path));
      await assert.rejects(writeMainnetPlan({},path));
      await unlink(path);
    });
  });
});

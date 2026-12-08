import assert from "node:assert/strict";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { describe, it } from "mocha";
import { createFreshRpcProvider } from "../scripts/fresh-rpc-provider.js";

describe("Fresh RPC provider (local mock only)", () => {
  it("does not reuse consecutive identical balance or nonce requests", async function () {
    this.timeout(5000);
    const calls = new Map<string, number>();
    const server = createServer(async (req, res) => {
      const chunks: Buffer[] = [];
      for await (const chunk of req) chunks.push(Buffer.from(chunk));
      const payload = JSON.parse(Buffer.concat(chunks).toString("utf8"));
      const answer = (request: {id: number; method: string}) => {
        const count = (calls.get(request.method) ?? 0) + 1;
        calls.set(request.method, count);
        if (request.method === "eth_chainId") return {jsonrpc:"2.0",id:request.id,result:"0x2105"};
        if (request.method === "eth_getBalance" || request.method === "eth_getTransactionCount")
          return {jsonrpc:"2.0",id:request.id,result:"0x"+count.toString(16)};
        return {jsonrpc:"2.0",id:request.id,error:{code:-32601,message:"Unexpected mock method"}};
      };
      res.setHeader("Content-Type","application/json");
      res.end(JSON.stringify(Array.isArray(payload) ? payload.map(answer) : answer(payload)));
    });
    await new Promise<void>((resolve, reject) => {
      server.once("error", reject);
      server.listen(0, "127.0.0.1", resolve);
    });
    const provider = createFreshRpcProvider("http://127.0.0.1:"+(server.address() as AddressInfo).port, {batchMaxCount:1});
    const address = "0x0000000000000000000000000000000000001234";
    try {
      assert.equal((await provider.getNetwork()).chainId,8453n);
      // Concurrent duplicate reads must also be separate requests; this avoids
      // relying on machine speed relative to ethers' default cache lifetime.
      const balances = await Promise.all([provider.getBalance(address,"latest"),provider.getBalance(address,"latest")]);
      assert.deepEqual(balances.sort((a,b)=>a<b?-1:a>b?1:0),[1n,2n]);
      assert.equal(await provider.getTransactionCount(address,"pending"),1);
      assert.equal(await provider.getTransactionCount(address,"pending"),2);
      assert.equal(calls.get("eth_getBalance"),2);
      assert.equal(calls.get("eth_getTransactionCount"),2);
    } finally {
      provider.destroy();
      server.closeAllConnections();
      await new Promise<void>((resolve,reject)=>server.close(error=>error?reject(error):resolve()));
    }
  });
});

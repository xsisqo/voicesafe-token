import assert from "node:assert/strict";
import { describe, it } from "mocha";
import { Wallet, Transaction, keccak256, getCreateAddress } from "ethers";
import { assertPlanStillCurrent, prepareApprovedTransaction, refreshApprovedPlan, signApprovedTransaction } from "../scripts/mainnet-signing.js";
const wallet = new Wallet("0x" + "01".repeat(32)); // deterministic test-only key
const data = "0x60006000";
const now = Date.parse("2026-07-14T12:00:00Z");
const tx = Transaction.from({type:2, chainId:8453n, nonce:0, gasLimit:120n,maxFeePerGas:10n,maxPriorityFeePerGas:1n,data,value:0n,accessList:[]});
const input = {from:wallet.address,nonce:0,now,data,approvedHash:tx.unsignedHash,approvedMaximum:2000n,balance:2000n,estimatedGas:100n,currentMaxFeePerGas:10n,currentPriorityFee:1n};
const plan = {chainId:8453,status:"unsigned-plan-only",from:wallet.address,nonce:0,bytecodeHash:keccak256(data),predictedAddress:getCreateAddress({from:wallet.address,nonce:0}),createdAt:new Date(now).toISOString(),approvedMaximumWei:"2000",estimatedExecutionGas:"100",executionWei:"1200",l1DataWei:"100",operatorWei:"50",estimatedBudgetWei:"1620",gasLimit:"120",maxFeePerGas:"10",maxPriorityFeePerGas:"1",unsignedTransactionHash:tx.unsignedHash};
const oracle = {l1:async (_:bigint)=>100n,operator:async (_:bigint)=>50n};
describe("Local mainnet signing safeguards",()=>{
  it("reconstructs and signs only the approved transaction",async()=>{
    const {transaction: approved, buffered}=await prepareApprovedTransaction(plan,input,oracle);
    assert.equal(buffered,1620n);
    const signed=await signApprovedTransaction(wallet,approved,wallet.address);
    assert.equal(Transaction.from(signed.raw).from,wallet.address);
    assert.equal(Transaction.from(signed.raw).unsignedHash,tx.unsignedHash);
    assert.equal(keccak256(signed.raw),signed.hash);
  });
  it("rejects modified gas limit",async()=>assert.rejects(prepareApprovedTransaction({...plan,gasLimit:"121"},input,oracle)));
  it("rejects changed fee cap",async()=>assert.rejects(prepareApprovedTransaction(plan,{...input,approvedMaximum:1999n},oracle)));
  it("rejects unapproved hash",async()=>assert.rejects(prepareApprovedTransaction(plan,{...input,approvedHash:"0x"+"00".repeat(32)},oracle)));
  it("rejects stale fee estimate",async()=>assert.rejects(prepareApprovedTransaction(plan,{...input,currentMaxFeePerGas:11n},oracle)));
  it("rejects insufficient padded gas",async()=>assert.rejects(prepareApprovedTransaction(plan,{...input,estimatedGas:101n},oracle)));
  it("rejects higher live L1 cost",async()=>assert.rejects(prepareApprovedTransaction(plan,input,{...oracle,l1:async()=>1000n})));
  for (const [label, patch] of Object.entries({
    wrongOriginalGas: {estimatedExecutionGas:"99"},
    wrongExecution: {executionWei:"1199"},
    wrongL1: {l1DataWei:"101"},
    wrongOperator: {operatorWei:"51"},
    wrongBudget: {estimatedBudgetWei:"1619"},
    missingBudget: {estimatedBudgetWei:undefined},
    noncanonicalAmount: {l1DataWei:"0100"},
    overCapOriginalQuote: {l1DataWei:"1000",estimatedBudgetWei:"2700"}
  })) {
    it("rejects inconsistent recorded quote: " + label, async () =>
      assert.rejects(prepareApprovedTransaction({...plan,...patch},input,oracle)));
  }
  it("accepts a changed live oracle quote within the independently approved cap",async()=>{
    const prepared=await prepareApprovedTransaction(plan,input,{...oracle,l1:async()=>200n});
    assert.equal(prepared.transaction.unsignedHash,tx.unsignedHash);
    assert.equal(prepared.buffered,1740n);
  });
  it("rejects another initial holder",async()=>assert.rejects(signApprovedTransaction(wallet,tx,"0x0000000000000000000000000000000000000001")));
});

describe("Final mainnet plan recheck", () => {
  const reader = (nonce = 0, occupied = false) => ({
    getTransactionCount: async (account: string) => account === wallet.address ? nonce : 0,
    getCode: async (account: string) => occupied && account !== wallet.address ? "0x60" : "0x",
    getBalance: async (_address: string, _tag: "latest" | "pending") => 2000n,
    getNetwork: async () => ({chainId: 8453n})
  });
  it("accepts unchanged account and current plan", async () =>
    assert.doesNotReject(assertPlanStillCurrent(plan, tx, wallet.address, reader(), 1620n, () => now)));
  it("rejects a nonce change after the fee quote", async () =>
    assert.rejects(assertPlanStillCurrent(plan, tx, wallet.address, reader(1), 1620n, () => now), /nonce changed/));
  it("rejects a newly occupied destination", async () =>
    assert.rejects(assertPlanStillCurrent(plan, tx, wallet.address, reader(0, true), 1620n, () => now), /Occupied/));
  for (const tag of ["latest", "pending"] as const) {
    it("rejects a balance shortfall in " + tag, async () =>
      assert.rejects(assertPlanStillCurrent(plan, tx, wallet.address, {
        ...reader(), getBalance: async (_, blockTag) => blockTag === tag ? 1619n : 2000n
      }, 1620n, () => now), /balance/));
  }
  it("rejects a changed chain", async () =>
    assert.rejects(assertPlanStillCurrent(plan, tx, wallet.address, {
      ...reader(), getNetwork: async () => ({chainId: 84532n})
    }, 1620n, () => now), /network/));
  it("rejects an invalid live budget", async () =>
    assert.rejects(assertPlanStillCurrent(plan, tx, wallet.address, reader(), 0n, () => now), /budget/));
  it("accepts balances exactly equal to the latest buffered quote", async () =>
    assert.doesNotReject(assertPlanStillCurrent(plan, tx, wallet.address, {
      ...reader(), getBalance: async () => 1620n
    }, 1620n, () => now)));
  it("checks expiry after the final network lookup", async () => {
    let time = now;
    await assert.rejects(assertPlanStillCurrent(plan, tx, wallet.address, {
      ...reader(), getNetwork: async () => {
        time = now + 1800001;
        return {chainId: 8453n};
      }
    }, 1620n, () => time), /expired/);
  });
  it("checks expiry after the asynchronous account lookup", async () => {
    let time = now;
    const account = reader();
    await assert.rejects(assertPlanStillCurrent(plan, tx, wallet.address, {
      ...account,
      getCode: async (address: string) => {
        time = now + 1800001;
        return account.getCode(address);
      }
    }, 1620n, () => time), /expired/);
  });
});

describe("Fresh complete quote before local signature", () => {
  const approval = {from:wallet.address,data,approvedHash:tx.unsignedHash,approvedMaximum:2000n};
  const reader = () => ({
    getNetwork: async () => ({chainId:8453n}),
    getTransactionCount: async (_address:string) => 0,
    getCode: async (_address:string) => "0x",
    getBalance: async (_address:string, _tag:"latest"|"pending") => 2000n,
    estimateGas: async () => 100n,
    getFeeData: async () => ({maxFeePerGas:10n,maxPriorityFeePerGas:1n})
  });
  const refresh = (r = reader(), o = oracle) =>
    refreshApprovedPlan(plan, approval, r, o, () => now);
  it("gets new L1 and operator quotes on every validation without changing the approved hash", async () => {
    let calls = 0;
    const o = {l1:async (_:bigint)=>BigInt(++calls)*100n,operator:async (_:bigint)=>50n};
    assert.equal((await refresh(reader(),o)).buffered,1620n);
    const second = await refresh(reader(),o);
    assert.equal(second.buffered,1740n);
    assert.equal(second.transaction.unsignedHash,approval.approvedHash);
    assert.equal(second.predictedAddress,plan.predictedAddress);
    assert.equal(calls,2);
  });
  it("rejects increased execution fee on refresh", async () => {
    await refresh();
    await assert.rejects(refresh({...reader(),getFeeData:async()=>({maxFeePerGas:11n,maxPriorityFeePerGas:1n})}), /Live gas or fee/);
  });
  it("rejects increased gas requirement on refresh", async () =>
    assert.rejects(refresh({...reader(),estimateGas:async()=>101n}), /Live gas or fee/));
  it("rejects a newly excessive operator fee", async () =>
    assert.rejects(refresh(reader(),{...oracle,operator:async()=>1000n}), /approved maximum/));
  it("fails closed if the fresh fee oracle becomes unavailable", async () =>
    assert.rejects(refresh(reader(),{...oracle,l1:async()=>{throw new Error("oracle unavailable");}}), /oracle unavailable/));
  it("rejects expiry during the refreshed quote", async () => {
    let time = now;
    await assert.rejects(refreshApprovedPlan(plan,approval,reader(),{
      ...oracle,operator:async()=>{time=now+1800001;return 50n;}
    },()=>time), /expired/);
  });
});

import assert from "node:assert/strict";
import { describe, it } from "mocha";
import { getCreateAddress } from "ethers";
import { checkDeploymentAccount } from "../scripts/mainnet-account-check.js";

describe("Mainnet account checks", () => {
  const from = "0x0000000000000000000000000000000000001234";
  const address = getCreateAddress({from, nonce: 3});
  const reader = (override: {nonce?: number; destinationNonce?: number; pendingDestinationNonce?: number; code?: string; pendingCode?: string} = {}) => ({
    getTransactionCount: async (account: string, tag: "latest" | "pending") =>
      account === from ? (tag === "pending" ? override.nonce ?? 3 : 3) :
        (tag === "pending" ? override.pendingDestinationNonce ?? 0 : override.destinationNonce ?? 0),
    getCode: async (account: string, tag: "latest" | "pending") =>
      account === address ? (tag === "pending" ? override.pendingCode ?? "0x" : override.code ?? "0x") : "0x"
  });
  it("accepts empty destination and consistent nonce", async () => assert.deepEqual(await checkDeploymentAccount(reader(), from), {nonce:3,address}));
  it("rejects pending deployer transaction", async () => assert.rejects(checkDeploymentAccount(reader({nonce:4}), from)));
  it("rejects nonzero destination nonce even without code", async () => assert.rejects(checkDeploymentAccount(reader({destinationNonce:1}), from)));
  it("rejects pending destination nonce", async () => assert.rejects(checkDeploymentAccount(reader({pendingDestinationNonce:1}), from)));
  it("rejects canonical and pending destination code", async () => {
    await assert.rejects(checkDeploymentAccount(reader({code:"0x60"}), from));
    await assert.rejects(checkDeploymentAccount(reader({pendingCode:"0x60"}), from));
  });
  it("fails closed on unavailable state", async () => assert.rejects(checkDeploymentAccount({...reader(), getCode: async () => { throw new Error("RPC unavailable"); }},from)));
});

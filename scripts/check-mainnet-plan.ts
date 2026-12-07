import "dotenv/config";
import { readFile } from "node:fs/promises";
import { JsonRpcProvider, getAddress, getCreateAddress, keccak256 } from "ethers";
import { validateMainnetPlan } from "./mainnet-plan-validation.js";

async function main(): Promise<void> {
  const expected = process.env.BASE_MAINNET_EXPECTED_DEPLOYER;
  if (!expected) throw new Error("Missing expected deployer.");
  const from = getAddress(expected);
  const provider = new JsonRpcProvider(process.env.BASE_MAINNET_RPC_URL ?? "https://mainnet.base.org");
  try {
    if ((await provider.getNetwork()).chainId !== 8453n) throw new Error("Wrong chain.");
    const plan = JSON.parse(await readFile("deployments/base-mainnet-plan.json", "utf8"));
    const artifact = JSON.parse(await readFile("artifacts/contracts/VoiceSafeToken.sol/VoiceSafeToken.json", "utf8"));
    const nonce = await provider.getTransactionCount(from, "pending");
    validateMainnetPlan(plan, { from, nonce, bytecodeHash: keccak256(artifact.bytecode), now: Date.now() });
    if (await provider.getCode(getCreateAddress({from, nonce})) !== "0x") throw new Error("Address occupied.");
    console.log("Plan validation passed. No transaction signed or broadcast.");
  } finally { provider.destroy(); }
}
main().catch(() => { console.error("Mainnet plan validation failed. Review plan and live inputs."); process.exitCode = 1; });

import { createFreshRpcProvider } from "./fresh-rpc-provider.js";
import { readPinnedMainnetArtifact } from "./mainnet-artifact.js";
import "dotenv/config";
import { readMainnetPlan } from "./mainnet-local-state.js";
import { getAddress } from "ethers";
import { refreshApprovedPlan } from "./mainnet-signing.js";
import { liveFeeOracle } from "./mainnet-live-fees.js";

async function main(): Promise<void> {
  const expected = process.env.BASE_MAINNET_EXPECTED_DEPLOYER;
  const cap = process.env.BASE_MAINNET_MAX_FEE_WEI;
  if (!expected || !cap || !/^[1-9][0-9]*$/.test(cap)) throw new Error("Missing expected deployer or positive fee cap.");
  const from = getAddress(expected);
  const provider = createFreshRpcProvider(process.env.BASE_MAINNET_RPC_URL ?? "https://mainnet.base.org");
  try {
    if ((await provider.getNetwork()).chainId !== 8453n) throw new Error("Wrong chain.");
    const plan = await readMainnetPlan();
    const planHash = (plan as Record<string, unknown> | null)?.unsignedTransactionHash;
    if (typeof planHash !== "string") throw new Error("Missing unsigned transaction hash.");
    const artifact = await readPinnedMainnetArtifact();
    // The plan's own hash is used solely for internal consistency here.
    // The separate sign-only command requires an independently approved hash.
    const {transaction: tx} = await refreshApprovedPlan(plan, {
      from,data:artifact.bytecode,approvedHash:planHash,approvedMaximum:BigInt(cap)
    },provider,liveFeeOracle(provider));
    console.log("Read-only plan consistency and live fee check passed. No approval, signature or broadcast.");
    console.log("Unsigned transaction hash:", tx.unsignedHash);
  } finally { provider.destroy(); }
}
main().catch(() => { console.error("Mainnet plan validation failed. Review plan and live inputs."); process.exitCode = 1; });

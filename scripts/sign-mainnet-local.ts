import { createFreshRpcProvider } from "./fresh-rpc-provider.js";
import { readPinnedMainnetArtifact } from "./mainnet-artifact.js";
import "dotenv/config";
import { Wallet, getAddress, keccak256 } from "ethers";
import { refreshApprovedPlan, signApprovedTransaction } from "./mainnet-signing.js";
import { liveFeeOracle } from "./mainnet-live-fees.js";
import { readMainnetPlan, reserveSigningState, writeSigningRecord } from "./mainnet-local-state.js";

async function main(): Promise<void> {
  if (process.env.BASE_MAINNET_SIGN_ONLY !== "true") throw new Error("Explicit local signing approval required.");
  const expected = process.env.BASE_MAINNET_EXPECTED_DEPLOYER;
  const holder = process.env.BASE_MAINNET_APPROVED_INITIAL_HOLDER;
  const approvedHash = process.env.BASE_MAINNET_APPROVED_UNSIGNED_HASH;
  const cap = process.env.BASE_MAINNET_MAX_FEE_WEI;
  const key = process.env.BASE_MAINNET_PRIVATE_KEY;
  if (!expected || !holder || !approvedHash || !cap || !/^[1-9][0-9]*$/.test(cap) || !key) throw new Error("Missing local approval configuration.");
  const from = getAddress(expected);
  const wallet = new Wallet(key); // deliberately offline signer
  if (wallet.address !== from || getAddress(holder) !== from) throw new Error("Unexpected initial holder.");
  const provider = createFreshRpcProvider(process.env.BASE_MAINNET_RPC_URL ?? "https://mainnet.base.org");
  try {
    if ((await provider.getNetwork()).chainId !== 8453n) throw new Error("Wrong network.");
    const plan = await readMainnetPlan();
    const artifact = await readPinnedMainnetArtifact();
    const data: string = artifact.bytecode;
    const approval = {from,data,approvedHash,approvedMaximum:BigInt(cap)};
    const oracle = liveFeeOracle(provider);
    await refreshApprovedPlan(plan, approval, provider, oracle);
    await reserveSigningState();
    // Refresh all fee components, not just the balance against an old quote.
    // Failed revalidation retains the exclusive reservation.
    const {transaction: tx, predictedAddress} = await refreshApprovedPlan(plan, approval, provider, oracle);
    const signed = await signApprovedTransaction(wallet,tx,holder);
    await writeSigningRecord({
      status:"signed-only-not-broadcast",raw:signed.raw,hash:signed.hash,unsignedHash:tx.unsignedHash,
      from,predictedAddress,bytecodeHash:keccak256(data),createdAt:new Date().toISOString()
    });
    console.log("Local signature saved; no broadcast. Transaction hash:",signed.hash);
    console.log("Keep local state private. Never re-sign automatically.");
  } finally {provider.destroy();}
}
main().catch(()=>{console.error("Local signing stopped. Inspect private state and approvals; never retry blindly.");process.exitCode=1;});

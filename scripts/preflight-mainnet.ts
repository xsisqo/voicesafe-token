import "dotenv/config";
import { JsonRpcProvider, Wallet, getAddress, formatEther, ContractFactory } from "ethers";
import { readFile } from "node:fs/promises";
import { validateMainnetFeeBudget } from "./mainnet-fee-budget.js";

async function main(): Promise<void> {
  const rpc = process.env.BASE_MAINNET_RPC_URL ?? "https://mainnet.base.org";
  const expected = process.env.BASE_MAINNET_EXPECTED_DEPLOYER;
  const key = process.env.BASE_MAINNET_PRIVATE_KEY;
  if (!expected || !key) throw new Error("Production signer and expected deployer must be configured locally.");
  const signer = new Wallet(key);
  if (signer.address !== getAddress(expected)) throw new Error("Unexpected production signer.");
  const provider = new JsonRpcProvider(rpc);
  try {
    const chain = await provider.getNetwork();
    if (chain.chainId !== 8453n) throw new Error("Expected Base mainnet chain ID 8453.");
    const balance = await provider.getBalance(signer.address);
    console.log("Base mainnet chain ID: 8453");
    console.log("Expected deployer:", signer.address);
    console.log("Balance:", formatEther(balance), "ETH");
    if (balance === 0n) throw new Error("Deployment wallet has no ETH.");
    const artifact = JSON.parse(await readFile("artifacts/contracts/VoiceSafeToken.sol/VoiceSafeToken.json", "utf8"));
    const factory = new ContractFactory(artifact.abi, artifact.bytecode);
    const tx = await factory.getDeployTransaction();
    const gas = await provider.estimateGas({ ...tx, from: signer.address });
    const fees = await provider.getFeeData();
    const fee = fees.maxFeePerGas ?? fees.gasPrice;
    if (fee === null || fee <= 0n) throw new Error("Fee estimate unavailable.");
    const cap = process.env.BASE_MAINNET_MAX_FEE_WEI;
    if (!cap || !/^[1-9][0-9]*$/.test(cap)) throw new Error("Explicit positive fee cap in wei required.");
    // This is a lower-bound check only: L1 data and operator fees remain unestimated.
    const executionBudget = validateMainnetFeeBudget({ execution: gas * fee, l1Data: 0n, operator: 0n, balance, approvedMaximum: BigInt(cap) });
    console.log("Estimated execution gas:", gas.toString());
    console.log("L2 execution budget with 20% margin:", formatEther(executionBudget), "ETH");
    console.log("Additional Base L1 data and operator fees are not included.");
    if (balance < executionBudget) throw new Error("Insufficient ETH for estimated L2 execution.");
    console.log("Read-only execution-cost check passed. Full fee check required before deployment. No transaction sent.");
  } finally {
    provider.destroy();
  }
}
main().catch(() => {
  console.error("Mainnet preflight failed. Check local signer, expected address, RPC and balance.");
  process.exitCode = 1;
});

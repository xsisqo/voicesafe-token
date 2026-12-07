import "dotenv/config";
import { JsonRpcProvider, Wallet, getAddress, formatEther } from "ethers";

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
    console.log("Read-only preflight passed. No transaction sent.");
  } finally {
    provider.destroy();
  }
}
main().catch(() => {
  console.error("Mainnet preflight failed. Check local signer, expected address, RPC and balance.");
  process.exitCode = 1;
});

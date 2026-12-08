import "dotenv/config";
import { JsonRpcProvider, getAddress, getCreateAddress, formatEther, ContractFactory } from "ethers";
import { readFile } from "node:fs/promises";
import { estimateFullMainnetFees, liveFeeOracle } from "./mainnet-live-fees.js";

async function main(): Promise<void> {
  const rpc = process.env.BASE_MAINNET_RPC_URL ?? "https://mainnet.base.org";
  const expected = process.env.BASE_MAINNET_EXPECTED_DEPLOYER;
  if (!expected) throw new Error("Expected deployer must be configured locally.");
  const from = getAddress(expected);
  const provider = new JsonRpcProvider(rpc);
  try {
    const chain = await provider.getNetwork();
    if (chain.chainId !== 8453n) throw new Error("Expected Base mainnet chain ID 8453.");
    const balance = await provider.getBalance(from);
    console.log("Base mainnet chain ID: 8453");
    console.log("Expected deployer:", from);
    console.log("Balance:", formatEther(balance), "ETH");
    if (balance === 0n) throw new Error("Deployment wallet has no ETH.");
    const artifact = JSON.parse(await readFile("artifacts/contracts/VoiceSafeToken.sol/VoiceSafeToken.json", "utf8"));
    const factory = new ContractFactory(artifact.abi, artifact.bytecode);
    const tx = await factory.getDeployTransaction();
    const gas = await provider.estimateGas({ ...tx, from: from });
    const fees = await provider.getFeeData();
    if (fees.maxFeePerGas === null || fees.maxPriorityFeePerGas === null || !tx.data) throw new Error("EIP-1559 fee estimate unavailable.");
    const cap = process.env.BASE_MAINNET_MAX_FEE_WEI;
    if (!cap || !/^[1-9][0-9]*$/.test(cap)) throw new Error("Explicit positive fee cap in wei required.");
    const nonce = await provider.getTransactionCount(from, "pending");
    if (nonce !== await provider.getTransactionCount(from, "latest")) throw new Error("Outstanding transaction; resolve before deployment.");
    if (await provider.getCode(from) !== "0x" || await provider.getCode(getCreateAddress({from,nonce})) !== "0x") throw new Error("Unexpected account or occupied deployment address.");
    const quote = await estimateFullMainnetFees({
      data: tx.data, nonce, estimatedGas: gas, maxFeePerGas: fees.maxFeePerGas,
      maxPriorityFeePerGas: fees.maxPriorityFeePerGas, balance, approvedMaximum: BigInt(cap)
    }, liveFeeOracle(provider));
    console.log("Estimated execution gas:", gas.toString());
    console.log("Padded gas limit:", quote.gasLimit.toString());
    console.log("L2 execution maximum:", formatEther(quote.execution), "ETH");
    console.log("L1 data estimate:", formatEther(quote.l1Data), "ETH");
    console.log("Operator estimate:", formatEther(quote.operator), "ETH");
    console.log("Total estimated budget with margin:", formatEther(quote.buffered), "ETH");
    console.log("Approved maximum:", formatEther(BigInt(cap)), "ETH");
    console.log("Read-only full fee estimate passed. Fees can change; not a hard on-chain total cap. No transaction sent.");
  } finally {
    provider.destroy();
  }
}
main().catch(() => {
  console.error("Mainnet preflight failed. Check expected address, RPC and balance; no key is needed.");
  process.exitCode = 1;
});

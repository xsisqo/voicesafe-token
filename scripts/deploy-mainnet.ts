import "dotenv/config";
import { readFile, mkdir, writeFile } from "node:fs/promises";
import { ContractFactory, JsonRpcProvider, getAddress, getCreateAddress, keccak256 } from "ethers";
import { estimateFullMainnetFees, liveFeeOracle } from "./mainnet-live-fees.js";

async function main(): Promise<void> {
  const expected = process.env.BASE_MAINNET_EXPECTED_DEPLOYER;
  if (!expected) throw new Error("Expected production deployer required.");
  const from = getAddress(expected);
  const provider = new JsonRpcProvider(process.env.BASE_MAINNET_RPC_URL ?? "https://mainnet.base.org");
  try {
    if ((await provider.getNetwork()).chainId !== 8453n) throw new Error("Wrong chain.");
    const artifact = JSON.parse(await readFile("artifacts/contracts/VoiceSafeToken.sol/VoiceSafeToken.json", "utf8"));
    const factory = new ContractFactory(artifact.abi, artifact.bytecode);
    const tx = await factory.getDeployTransaction();
    const nonce = await provider.getTransactionCount(from, "pending");
    if (nonce !== await provider.getTransactionCount(from, "latest")) throw new Error("Outstanding transaction; resolve before planning.");
    const address = getCreateAddress({ from, nonce });
    if (await provider.getCode(from) !== "0x" || await provider.getCode(address) !== "0x") throw new Error("Unexpected account or occupied deployment address.");
    const gas = await provider.estimateGas({ ...tx, from });
    const cap = process.env.BASE_MAINNET_MAX_FEE_WEI;
    if (!cap || !/^[1-9][0-9]*$/.test(cap)) throw new Error("Explicit positive fee cap in wei required.");
    const fees = await provider.getFeeData();
    if (fees.maxFeePerGas === null || fees.maxPriorityFeePerGas === null || !tx.data) throw new Error("EIP-1559 fee estimate unavailable.");
    const quote = await estimateFullMainnetFees({
      data: tx.data, nonce, estimatedGas: gas, maxFeePerGas: fees.maxFeePerGas,
      maxPriorityFeePerGas: fees.maxPriorityFeePerGas, balance: await provider.getBalance(from), approvedMaximum: BigInt(cap)
    }, liveFeeOracle(provider));
    const plan = {
      chainId: 8453, from, nonce, predictedAddress: address, bytecodeHash: keccak256(artifact.bytecode),
      estimatedExecutionGas: gas.toString(), gasLimit: quote.gasLimit.toString(),
      maxFeePerGas: fees.maxFeePerGas.toString(), maxPriorityFeePerGas: fees.maxPriorityFeePerGas.toString(),
      executionWei: quote.execution.toString(), l1DataWei: quote.l1Data.toString(), operatorWei: quote.operator.toString(),
      estimatedBudgetWei: quote.buffered.toString(), approvedMaximumWei: cap,
      unsignedTransactionHash: quote.transaction.unsignedHash,
      createdAt: new Date().toISOString(), status: "unsigned-plan-only"
    };
    await mkdir("deployments", { recursive: true });
    await writeFile("deployments/base-mainnet-plan.json", JSON.stringify(plan, null, 2) + "\n", { flag: "wx", mode: 0o600 });
    console.log(JSON.stringify(plan, null, 2));
    console.log("Plan only. No transaction signed or broadcast. Nonce and fees must be revalidated before deployment.");
  } finally {
    provider.destroy();
  }
}
main().catch(() => {
  console.error("Mainnet plan failed. Check RPC, expected deployer, build and existing plan. Do not retry blindly.");
  process.exitCode = 1;
});

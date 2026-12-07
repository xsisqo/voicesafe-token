import "dotenv/config";
import { readFile, mkdir, writeFile } from "node:fs/promises";
import { ContractFactory, JsonRpcProvider, getAddress, getCreateAddress, keccak256 } from "ethers";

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
    const address = getCreateAddress({ from, nonce });
    if (await provider.getCode(address) !== "0x") throw new Error("Predicted address already contains code.");
    const gas = await provider.estimateGas({ ...tx, from });
    const plan = { chainId: 8453, from, nonce, predictedAddress: address, bytecodeHash: keccak256(artifact.bytecode), estimatedExecutionGas: gas.toString(), createdAt: new Date().toISOString(), status: "unsigned-plan-only" };
    await mkdir("deployments", { recursive: true });
    await writeFile("deployments/base-mainnet-plan.json", JSON.stringify(plan, null, 2) + "\n", { flag: "wx" });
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

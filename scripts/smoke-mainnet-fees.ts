import { createFreshRpcProvider } from "./fresh-rpc-provider.js";
import { getBytes, Transaction } from "ethers";
import { readFile } from "node:fs/promises";
import { GAS_PRICE_ORACLE, liveFeeOracle } from "./mainnet-live-fees.js";

async function main() {
  // Fixed public endpoint, no dotenv, no accounts, no signatures or broadcasts.
  const provider = createFreshRpcProvider("https://mainnet.base.org");
  try {
    if ((await provider.getNetwork()).chainId !== 8453n) throw new Error("Wrong network");
    if (await provider.getCode(GAS_PRICE_ORACLE) === "0x") throw new Error("Missing oracle");
    const fees = await provider.getFeeData();
    if (fees.maxFeePerGas === null || fees.maxPriorityFeePerGas === null ||
        fees.maxFeePerGas <= 0n || fees.maxPriorityFeePerGas < 0n ||
        fees.maxPriorityFeePerGas > fees.maxFeePerGas) throw new Error("Invalid EIP-1559 fees");
    const artifact = JSON.parse(await readFile("artifacts/contracts/VoiceSafeToken.sol/VoiceSafeToken.json", "utf8"));
    // Synthetic unsigned transaction: fixed sample gas, NOT an estimate of actual deployment gas.
    const gasLimit = 1_000_000n;
    const tx = Transaction.from({type:2, chainId:8453n, nonce:0, gasLimit,
      maxFeePerGas:fees.maxFeePerGas, maxPriorityFeePerGas:fees.maxPriorityFeePerGas,
      data:artifact.bytecode,value:0n,accessList:[]});
    const bytes = BigInt(getBytes(tx.unsignedSerialized).length);
    if (bytes <= 0n) throw new Error("Empty sample");
    const oracle = liveFeeOracle(provider);
    const [l1, operator] = await Promise.all([oracle.l1(bytes),oracle.operator(gasLimit)]);
    if (typeof l1 !== "bigint" || typeof operator !== "bigint" || l1 < 0n || operator < 0n) throw new Error("Invalid oracle values");
    console.log(JSON.stringify({checkedAt:new Date().toISOString(),chainId:8453,
      block:await provider.getBlockNumber(),sampleGas:gasLimit.toString(),unsignedBytes:bytes.toString(),
      maxFeePerGasWei:fees.maxFeePerGas.toString(),l1Wei:l1.toString(),operatorWei:operator.toString()}));
    console.log("Read-only oracle smoke check; not a wallet-specific quote or release authorization.");
  } finally { provider.destroy(); }
}
main().catch(() => { console.error("Live fee smoke check failed; public RPC may be unavailable."); process.exitCode = 1; });

import "dotenv/config";
import { readFile } from "node:fs/promises";
import { JsonRpcProvider, getAddress, keccak256 } from "ethers";
import { readSigningRecord } from "./mainnet-local-state.js";
import { classifyRecovery } from "./mainnet-recovery.js";

async function main(): Promise<void> {
  const expected = process.env.BASE_MAINNET_EXPECTED_DEPLOYER;
  if (!expected) throw new Error("Missing expected holder.");
  const record = await readSigningRecord();
  const artifact = JSON.parse(await readFile("artifacts/contracts/VoiceSafeToken.sol/VoiceSafeToken.json","utf8"));
  if (record.from !== getAddress(expected) || record.bytecodeHash !== keccak256(artifact.bytecode)) throw new Error("Record does not match expected holder or clean build.");
  const provider = new JsonRpcProvider(process.env.BASE_MAINNET_RPC_URL ?? "https://mainnet.base.org");
  try {
    if ((await provider.getNetwork()).chainId !== 8453n) throw new Error("Wrong chain.");
    const [receipt,observed,latestNonce,pendingNonce,finalized] = await Promise.all([
      provider.getTransactionReceipt(record.hash),
      provider.getTransaction(record.hash),
      provider.getTransactionCount(record.from!,"latest"),
      provider.getTransactionCount(record.from!,"pending"),
      provider.getBlock("finalized").catch(()=>null)
    ]);
    // Inspect runtime at the receipt block, then recheck its canonical hash.
    // No receipt means the current code is only evidence of a possible conflict.
    const code = await provider.getCode(record.predictedAddress,receipt?.blockNumber ?? "latest");
    const canonical = receipt ? await provider.getBlock(receipt.blockNumber) : null;
    const result = classifyRecovery({
      nonce:record.tx.nonce,latestNonce,pendingNonce,knownTransaction:observed !== null,
      hasCode:code !== "0x",codeMatches:keccak256(code) === keccak256(artifact.deployedBytecode),
      receipt:receipt ? {status:receipt.status,addressMatches:receipt.contractAddress === record.predictedAddress && receipt.from === record.from,blockNumber:receipt.blockNumber,canonical:!!canonical && canonical.hash === receipt.blockHash,identityMatches:receipt.hash === record.hash && receipt.from === record.from && receipt.to === null} : null,
      finalizedBlock:finalized?.number ?? null
    });
    console.log("Deployment transaction:",record.hash);
    console.log("Predicted address:",record.predictedAddress);
    console.log("Recovery status:",result);
    console.log("Read-only inspection. No retry or broadcast is authorized by this result.");
    if (result !== "finalized") process.exitCode = 1;
  } finally {provider.destroy();}
}
main().catch(()=>{console.error("Recovery inspection failed. Preserve local state; do not retry deployment.");process.exitCode=1;});

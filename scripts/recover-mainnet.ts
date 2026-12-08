import { createFreshRpcProvider } from "./fresh-rpc-provider.js";
import { readPinnedMainnetArtifact } from "./mainnet-artifact.js";
import "dotenv/config";
import { getAddress, keccak256 } from "ethers";
import { readSigningRecord } from "./mainnet-local-state.js";
import { classifyRecovery, requireRecoveryTransaction, stableRecoveryFinality } from "./mainnet-recovery.js";

async function main(): Promise<void> {
  const expected = process.env.BASE_MAINNET_EXPECTED_DEPLOYER;
  if (!expected) throw new Error("Missing expected holder.");
  const record = await readSigningRecord();
  const artifact = await readPinnedMainnetArtifact();
  if (record.from !== getAddress(expected) || record.bytecodeHash !== keccak256(artifact.bytecode)) throw new Error("Record does not match expected holder or clean build.");
  const provider = createFreshRpcProvider(process.env.BASE_MAINNET_RPC_URL ?? "https://mainnet.base.org");
  try {
    if ((await provider.getNetwork()).chainId !== 8453n) throw new Error("Wrong chain.");
    const [receipt,observed,latestNonce,pendingNonce,finalized] = await Promise.all([
      provider.getTransactionReceipt(record.hash),
      provider.getTransaction(record.hash),
      provider.getTransactionCount(record.from!,"latest"),
      provider.getTransactionCount(record.from!,"pending"),
      provider.getBlock("finalized").catch(()=>null)
    ]);
    requireRecoveryTransaction({hash:record.hash,from:record.from!,nonce:record.tx.nonce,bytecodeHash:record.bytecodeHash}, observed,
      receipt ? {number:receipt.blockNumber,hash:receipt.blockHash} : null);
    // Inspect runtime at the receipt block, then recheck its canonical hash.
    // No receipt means the current code is only evidence of a possible conflict.
    const code = await provider.getCode(record.predictedAddress,receipt?.blockNumber ?? "latest");
    const [canonical, finalizedAfter] = await Promise.all([
      receipt ? provider.getBlock(receipt.blockNumber) : Promise.resolve(null),
      finalized ? provider.getBlock(finalized.number) : Promise.resolve(null)
    ]);
    const finalizedBlock = stableRecoveryFinality(finalized, finalizedAfter);
    const result = classifyRecovery({
      nonce:record.tx.nonce,latestNonce,pendingNonce,knownTransaction:observed !== null,
      hasCode:code !== "0x",codeMatches:keccak256(code) === keccak256(artifact.deployedBytecode),
      receipt:receipt ? {status:receipt.status,addressMatches:receipt.contractAddress === record.predictedAddress && receipt.from === record.from,blockNumber:receipt.blockNumber,canonical:!!canonical && canonical.number === receipt.blockNumber && canonical.hash === receipt.blockHash && canonical.transactions.includes(record.hash),identityMatches:receipt.hash === record.hash && receipt.from === record.from && receipt.to === null} : null,
      finalizedBlock
    });
    console.log("Deployment transaction:",record.hash);
    console.log("Predicted address:",record.predictedAddress);
    console.log("Recovery status:",result);
    console.log("Read-only inspection. No retry or broadcast is authorized by this result.");
    if (result !== "finalized") process.exitCode = 1;
  } finally {provider.destroy();}
}
main().catch(()=>{console.error("Recovery inspection failed. Preserve local state; do not retry deployment.");process.exitCode=1;});

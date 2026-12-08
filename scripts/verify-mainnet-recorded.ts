import { createFreshRpcProvider } from "./fresh-rpc-provider.js";
import { readPinnedMainnetArtifact } from "./mainnet-artifact.js";
import "dotenv/config";
import { Contract, getAddress, keccak256 } from "ethers";
import { readSigningRecord } from "./mainnet-local-state.js";
import { requireFinalizedVerification, requireRecordedCreation, requireVerificationBlock, requireStableVerificationSnapshot } from "./mainnet-verification.js";
import { createHardhatCommandRunner, runCleanBuild } from "./hardhat-workflows.js";
import { requireBaseScanApiKey } from "./verification-utils.js";

async function main(): Promise<void> {
  const expected = process.env.BASE_MAINNET_EXPECTED_DEPLOYER;
  if (!expected) throw new Error("Expected holder required.");
  requireBaseScanApiKey(process.env.BASESCAN_API_KEY);
  const record = await readSigningRecord();
  const run = createHardhatCommandRunner();
  runCleanBuild(run);
  const artifact = await readPinnedMainnetArtifact();
  const from = getAddress(expected);
  if (record.from !== from || record.bytecodeHash !== keccak256(artifact.bytecode)) throw new Error("Unexpected signing record.");
  const provider = createFreshRpcProvider(process.env.BASE_MAINNET_RPC_URL ?? "https://mainnet.base.org");
  let address: string;
  try {
    const chain = await provider.getNetwork();
    if (chain.chainId !== 8453n) throw new Error("Wrong network.");
    const receipt = await provider.getTransactionReceipt(record.hash);
    const finalized = await provider.getBlock("finalized");
    if (!receipt || !finalized || finalized.number < receipt.blockNumber) throw new Error("Deployment not finalized.");
    const [canonical, tx] = await Promise.all([
      provider.getBlock(receipt.blockNumber), provider.getTransaction(record.hash)
    ]);
    const expectedBlock = {number:receipt.blockNumber,hash:receipt.blockHash,transactionHash:record.hash};
    requireVerificationBlock(expectedBlock, canonical);
    requireRecordedCreation({
      hash:record.hash,from,nonce:record.tx.nonce,bytecodeHash:record.bytecodeHash,
      blockHash:receipt.blockHash,blockNumber:receipt.blockNumber,tx
    });
    const blockTag = finalized.number;
    const token = new Contract(record.predictedAddress,artifact.abi,provider);
    const [code,name,symbol,decimals,totalSupply] = await Promise.all([
      provider.getCode(record.predictedAddress,blockTag),
      token.name({blockTag}),token.symbol({blockTag}),token.decimals({blockTag}),token.totalSupply({blockTag})
    ]);
    // Recheck the receipt and finalized snapshot after reading historical state.
    const [canonicalAfter, finalizedAfter] = await Promise.all([
      provider.getBlock(receipt.blockNumber), provider.getBlock(blockTag)
    ]);
    requireVerificationBlock(expectedBlock, canonicalAfter);
    requireStableVerificationSnapshot(finalized, finalizedAfter, receipt.blockNumber);
    address = requireFinalizedVerification({
      chainId:chain.chainId,from,nonce:record.tx.nonce,address:record.predictedAddress,hash:record.hash,
      receipt,canonicalBlockHash:canonicalAfter?.hash ?? null,finalizedBlock:blockTag,
      runtimeHash:keccak256(code),expectedRuntimeHash:keccak256(artifact.deployedBytecode),
      name,symbol,decimals,totalSupply
    });
  } finally {provider.destroy();}
  // Explorer submission contains public source and address only; no signing or broadcast.
  run(["verify","--network","baseMainnet","--build-profile","default",address]);
  console.log("Explorer verification command succeeded for",address);
}
main().catch(()=>{console.error("Mainnet verification stopped. Check finalized deployment, clean build and explorer configuration locally. Never redeploy to retry verification.");process.exitCode=1;});

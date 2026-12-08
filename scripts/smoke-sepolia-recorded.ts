import { createFreshRpcProvider } from "./fresh-rpc-provider.js";
import { readFile } from "node:fs/promises";
import { Contract, FetchRequest, getAddress, getCreateAddress } from "ethers";

import { inspectBytecode, collectRecordedSnapshotEvidence, requireRecordedSnapshotEvidence, corroborateHistoricalReceipt } from "./bytecode-diagnostics.js";

async function main(): Promise<void> {
  const record = JSON.parse(await readFile("deployments/base-sepolia.json","utf8"));
  const artifact = JSON.parse(await readFile("artifacts/contracts/VoiceSafeToken.sol/VoiceSafeToken.json","utf8"));
  if (record.chainId !== 84532 || record.network !== "baseSepolia") throw new Error("Unexpected testnet record.");
  const address = getAddress(record.contractAddress);
  const from = getAddress(record.deployerAddress);
  // Fixed public endpoint, no credentials or wallet. Never submit transactions.
  const provider = createFreshRpcProvider("https://sepolia.base.org");
  try {
    if ((await provider.getNetwork()).chainId !== 84532n) throw new Error("Unexpected network.");
    const [receipt, tx, finalized] = await Promise.all([
      provider.getTransactionReceipt(record.deploymentTransactionHash),
      provider.getTransaction(record.deploymentTransactionHash),
      provider.getBlock("finalized")
    ]);
    if (!receipt) throw new Error("Recorded testnet receipt is unavailable.");
    if (!tx) throw new Error("Recorded testnet transaction is unavailable.");
    if (!finalized || !finalized.hash) throw new Error("Testnet finalized block is unavailable.");
    if (receipt.hash !== record.deploymentTransactionHash || tx.hash !== receipt.hash)
      throw new Error("Recorded testnet transaction hash mismatch.");
    if (receipt.status !== 1 || receipt.to !== null || tx.to !== null)
      throw new Error("Recorded testnet transaction is not a successful contract creation.");
    if (tx.chainId !== 84532n) throw new Error("Recorded testnet transaction chain ID mismatch.");
    if (getAddress(tx.from) !== from || getAddress(receipt.from) !== from)
      throw new Error("Recorded testnet deployer mismatch.");
    if (!receipt.contractAddress || getAddress(receipt.contractAddress) !== address ||
        getCreateAddress({from,nonce:tx.nonce}) !== address)
      throw new Error("Recorded testnet CREATE address mismatch.");
    if (receipt.blockNumber !== record.blockNumber || tx.blockHash !== receipt.blockHash ||
        tx.blockNumber !== receipt.blockNumber)
      throw new Error("Recorded testnet block identity mismatch.");
    if (finalized.number < receipt.blockNumber)
      throw new Error("Recorded testnet creation is not finalized.");
    const creation = inspectBytecode(tx.data, artifact.bytecode);
    console.log("Creation bytecode diagnostic (exact equality required):", JSON.stringify(creation));
    const blockTag = finalized.number;
    const token = new Contract(address,artifact.abi,provider);
    const evidence = await collectRecordedSnapshotEvidence({
      localRuntime: artifact.deployedBytecode,
      readRuntime: () => provider.getCode(address,blockTag),
      readMetadata: async () => {
        const [name,symbol,decimals,totalSupply] = await Promise.all([
          token.name({blockTag}),token.symbol({blockTag}),
          token.decimals({blockTag}),token.totalSupply({blockTag})
        ]);
        return name === "VoiceSafe Token" && symbol === "VSAFE" && decimals === 18n &&
          totalSupply === 100_000_000n * 10n ** 18n;
      },
      readCanonicalReceipt: async () => {
        const block = await provider.getBlock(receipt.blockNumber);
        if (!block?.hash) throw new Error("Historical receipt block unavailable.");
        return block.hash === receipt.blockHash;
      },
      readFinalizedSnapshot: async () => {
        const block = await provider.getBlock(blockTag);
        if (!block?.hash) throw new Error("Finalized snapshot unavailable.");
        return block.hash === finalized.hash;
      }
    });
    console.log("Recorded testnet snapshot diagnostics (not proof of provenance):", JSON.stringify(evidence));
    if (evidence.canonicalReceiptStatus === "unavailable") {
      // Fixed public testnet endpoint; no credentials, no writes, no automatic fallback for approval.
      const request = new FetchRequest("https://base-sepolia-rpc.publicnode.com");
      request.timeout = 10000;
      const secondary = createFreshRpcProvider(request, { batchMaxCount: 1 });
      try {
        const corroboration = await corroborateHistoricalReceipt({
          blockNumber: receipt.blockNumber,
          blockHash: receipt.blockHash,
          transactionHash: receipt.hash,
          readChainId: async () => (await secondary.getNetwork()).chainId,
          readFinalizedNumber: async () => (await secondary.getBlock("finalized"))?.number ?? null,
          readBlock: () => secondary.getBlock(receipt.blockNumber)
        });
        console.log("Independent public RPC historical receipt corroboration (diagnostic only):", corroboration);
      } finally { secondary.destroy(); }
    }
    requireRecordedSnapshotEvidence(creation.exactMatch, evidence);
    console.log("Recorded Base Sepolia contract:",address);
    console.log("Creation receipt, finalized runtime and fixed token supply match. Read-only; no transaction sent.");
  } finally { provider.destroy(); }
}
main().catch((error: unknown) => {
  console.error("Recorded Sepolia smoke check failed:",error instanceof Error ? error.message : "unknown error");
  process.exitCode = 1;
});

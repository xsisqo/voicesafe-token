import { readFile } from "node:fs/promises";
import { Contract, JsonRpcProvider, getAddress, getCreateAddress } from "ethers";

import { inspectBytecode } from "./bytecode-diagnostics.js";

async function main(): Promise<void> {
  const record = JSON.parse(await readFile("deployments/base-sepolia.json","utf8"));
  const artifact = JSON.parse(await readFile("artifacts/contracts/VoiceSafeToken.sol/VoiceSafeToken.json","utf8"));
  if (record.chainId !== 84532 || record.network !== "baseSepolia") throw new Error("Unexpected testnet record.");
  const address = getAddress(record.contractAddress);
  const from = getAddress(record.deployerAddress);
  // Fixed public endpoint, no credentials or wallet. Never submit transactions.
  const provider = new JsonRpcProvider("https://sepolia.base.org");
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
    const [code,name,symbol,decimals,totalSupply] = await Promise.all([
      provider.getCode(address,blockTag),token.name({blockTag}),token.symbol({blockTag}),
      token.decimals({blockTag}),token.totalSupply({blockTag})
    ]);
    const [canonical,snapshot] = await Promise.all([
      provider.getBlock(receipt.blockNumber),provider.getBlock(blockTag)
    ]);
    if (canonical?.hash !== receipt.blockHash || snapshot?.hash !== finalized.hash)
      throw new Error("Recorded testnet canonical block or finalized snapshot changed.");
    const runtime = inspectBytecode(code, artifact.deployedBytecode);
    console.log("Runtime bytecode diagnostic (exact equality required):", JSON.stringify(runtime));
    const metadataMatches = name === "VoiceSafe Token" && symbol === "VSAFE" && decimals === 18n &&
        totalSupply === 100_000_000n * 10n ** 18n;
    console.log("Recorded finalized token metadata and supply match:", metadataMatches);
    if (!creation.exactMatch || !runtime.exactMatch || !metadataMatches)
      throw new Error("Recorded testnet provenance check failed: exact creation=" + creation.exactMatch +
        ", exact runtime=" + runtime.exactMatch + ", metadata=" + metadataMatches +
        ". Diagnostic trailer hints cannot clear this gate.");
    console.log("Recorded Base Sepolia contract:",address);
    console.log("Creation receipt, finalized runtime and fixed token supply match. Read-only; no transaction sent.");
  } finally { provider.destroy(); }
}
main().catch((error: unknown) => {
  console.error("Recorded Sepolia smoke check failed:",error instanceof Error ? error.message : "unknown error");
  process.exitCode = 1;
});

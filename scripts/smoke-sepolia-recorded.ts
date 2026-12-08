import { readFile } from "node:fs/promises";
import { Contract, JsonRpcProvider, getAddress, getCreateAddress, keccak256 } from "ethers";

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
    const creationHash = keccak256(tx.data);
    const expectedCreationHash = keccak256(artifact.bytecode);
    if (creationHash !== expectedCreationHash)
      throw new Error("Recorded testnet creation bytecode mismatch: chain " + creationHash + ", clean build " + expectedCreationHash);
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
    const runtimeHash = keccak256(code);
    const expectedRuntimeHash = keccak256(artifact.deployedBytecode);
    if (runtimeHash !== expectedRuntimeHash)
      throw new Error("Recorded testnet runtime bytecode mismatch: chain " + runtimeHash + ", clean build " + expectedRuntimeHash);
    if (name !== "VoiceSafe Token" || symbol !== "VSAFE" || decimals !== 18n ||
        totalSupply !== 100_000_000n * 10n ** 18n)
      throw new Error("Recorded testnet token metadata or fixed supply mismatch.");
    console.log("Recorded Base Sepolia contract:",address);
    console.log("Creation receipt, finalized runtime and fixed token supply match. Read-only; no transaction sent.");
  } finally { provider.destroy(); }
}
main().catch((error: unknown) => {
  console.error("Recorded Sepolia smoke check failed:",error instanceof Error ? error.message : "unknown error");
  process.exitCode = 1;
});

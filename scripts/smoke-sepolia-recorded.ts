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
    if (!receipt || !tx || !finalized || !finalized.hash ||
        receipt.hash !== record.deploymentTransactionHash || tx.hash !== receipt.hash ||
        receipt.status !== 1 || receipt.to !== null || tx.to !== null ||
        tx.chainId !== 84532n || tx.from !== from || receipt.from !== from ||
        receipt.contractAddress !== address || getCreateAddress({from,nonce:tx.nonce}) !== address ||
        receipt.blockNumber !== record.blockNumber || tx.blockHash !== receipt.blockHash ||
        finalized.number < receipt.blockNumber || keccak256(tx.data) !== keccak256(artifact.bytecode)) {
      throw new Error("Recorded testnet creation is not finalized or does not match the clean build.");
    }
    const blockTag = finalized.number;
    const token = new Contract(address,artifact.abi,provider);
    const [code,name,symbol,decimals,totalSupply] = await Promise.all([
      provider.getCode(address,blockTag),token.name({blockTag}),token.symbol({blockTag}),
      token.decimals({blockTag}),token.totalSupply({blockTag})
    ]);
    const [canonical,snapshot] = await Promise.all([
      provider.getBlock(receipt.blockNumber),provider.getBlock(blockTag)
    ]);
    if (canonical?.hash !== receipt.blockHash || snapshot?.hash !== finalized.hash ||
        keccak256(code) !== keccak256(artifact.deployedBytecode) ||
        name !== "VoiceSafe Token" || symbol !== "VSAFE" || decimals !== 18n ||
        totalSupply !== 100_000_000n * 10n ** 18n) throw new Error("Recorded testnet state does not match the finalized clean build.");
    console.log("Recorded Base Sepolia contract:",address);
    console.log("Creation receipt, finalized runtime and fixed token supply match. Read-only; no transaction sent.");
  } finally { provider.destroy(); }
}
main().catch((error: unknown) => {
  console.error("Recorded Sepolia smoke check failed:",error instanceof Error ? error.message : "unknown error");
  process.exitCode = 1;
});

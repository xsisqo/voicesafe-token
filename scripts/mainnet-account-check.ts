import { getCreateAddress } from "ethers";

type AccountReader = {
  getTransactionCount(address: string, blockTag: "latest" | "pending"): Promise<number>;
  getCode(address: string, blockTag: "latest" | "pending"): Promise<string>;
};

// EIP-684: creation fails if the destination has nonzero nonce OR nonempty code.
// A balance alone does not prevent creation. Pending state is advisory, not a reservation.
export async function checkDeploymentAccount(reader: AccountReader, from: string) {
  const [nonce, latestNonce, latestCode, pendingCode] = await Promise.all([
    reader.getTransactionCount(from, "pending"), reader.getTransactionCount(from, "latest"),
    reader.getCode(from, "latest"), reader.getCode(from, "pending")
  ]);
  if (!Number.isSafeInteger(nonce) || nonce < 0 || nonce !== latestNonce ||
      latestCode !== "0x" || pendingCode !== "0x") throw new Error("Unexpected deployer or outstanding transaction.");
  const address = getCreateAddress({from, nonce});
  const [destinationNonce, pendingDestinationNonce, destinationCode, pendingDestinationCode] = await Promise.all([
    reader.getTransactionCount(address, "latest"), reader.getTransactionCount(address, "pending"),
    reader.getCode(address, "latest"), reader.getCode(address, "pending")
  ]);
  if (destinationNonce !== 0 || pendingDestinationNonce !== 0 ||
      destinationCode !== "0x" || pendingDestinationCode !== "0x") throw new Error("Occupied deployment address.");
  return { nonce, address };
}

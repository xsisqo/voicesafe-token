import { mkdir, open, readFile, lstat } from "node:fs/promises";
import { dirname, join } from "node:path";
import { Transaction, getAddress, getCreateAddress, keccak256 } from "ethers";

export const LOCAL_STATE_DIR = "deployments/base-mainnet-local";
const SIGNED_FILENAME = "signed.json";

export async function reserveSigningState(dir = LOCAL_STATE_DIR): Promise<void> {
  if (process.platform === "win32") throw new Error("Local signing requires verified POSIX permissions.");
  // Exclusive directory creation is the lock. Never automatically remove it.
  await mkdir(dir, {mode:0o700});
  await syncDirectory(dirname(dir));
}

async function syncDirectory(dir: string): Promise<void> {
  const fd = await open(dir, "r");
  try { await fd.sync(); } finally { await fd.close(); }
}

export function parseSigningRecord(value: unknown) {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("Invalid signing record.");
  const p = value as Record<string,unknown>;
  if (p.status !== "signed-only-not-broadcast" || typeof p.raw !== "string" ||
      typeof p.hash !== "string" || typeof p.unsignedHash !== "string" ||
      typeof p.from !== "string" || typeof p.predictedAddress !== "string" ||
      typeof p.bytecodeHash !== "string") throw new Error("Invalid signing record fields.");
  const tx = Transaction.from(p.raw);
  if (!tx.signature || tx.chainId !== 8453n || tx.type !== 2 || tx.to !== null ||
      tx.value !== 0n || tx.hash !== p.hash || tx.unsignedHash !== p.unsignedHash ||
      tx.from !== getAddress(p.from) || keccak256(tx.data) !== p.bytecodeHash ||
      getCreateAddress({from: p.from,nonce:tx.nonce}) !== p.predictedAddress) throw new Error("Signing record mismatch.");
  return {tx, hash:p.hash, from:tx.from, predictedAddress:p.predictedAddress, bytecodeHash:p.bytecodeHash};
}

export async function writeSigningRecord(record: unknown, dir = LOCAL_STATE_DIR): Promise<void> {
  parseSigningRecord(record);
  const info = await lstat(dir);
  if (!info.isDirectory() || (info.mode & 0o077) !== 0) throw new Error("Unsafe local state directory.");
  const fd = await open(join(dir,SIGNED_FILENAME),"wx",0o600);
  try { await fd.writeFile(JSON.stringify(record,null,2)+"\n","utf8"); await fd.sync(); }
  finally { await fd.close(); }
  await syncDirectory(dir);
}

export async function readSigningRecord(dir = LOCAL_STATE_DIR) {
  const info = await lstat(dir);
  const path = join(dir,SIGNED_FILENAME);
  const file = await lstat(path);
  if (!info.isDirectory() || !file.isFile() || (info.mode & 0o077) !== 0 || (file.mode & 0o077) !== 0) throw new Error("Unsafe local signing state.");
  return parseSigningRecord(JSON.parse(await readFile(path,"utf8")));
}

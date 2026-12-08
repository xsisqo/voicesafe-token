import { mkdir, open, lstat, type FileHandle } from "node:fs/promises";
import { constants, type Stats } from "node:fs";
import { dirname, join } from "node:path";
import { Transaction, getAddress, getCreateAddress, keccak256 } from "ethers";

export const LOCAL_STATE_DIR = "deployments/base-mainnet-local";
const SIGNED_FILENAME = "signed.json";
export const MAINNET_PLAN_PATH = "deployments/base-mainnet-plan.json";
const MAX_RECORD_BYTES = 1024 * 1024;

function localUid(): number {
  if (process.platform === "win32" || typeof process.getuid !== "function" ||
      !constants.O_NOFOLLOW || !constants.O_DIRECTORY) throw new Error("Local signing requires verified POSIX permissions.");
  return process.getuid();
}

function checkDirectory(info: Stats, privateOnly: boolean): void {
  if (!info.isDirectory() || info.uid !== localUid() ||
      (info.mode & (privateOnly ? 0o077 : 0o022)) !== 0) throw new Error("Unsafe local state directory.");
}

async function checkParent(dir: string): Promise<void> {
  checkDirectory(await lstat(dirname(dir)), false);
}

async function checkPrivateFile(fd: FileHandle): Promise<Stats> {
  const info = await fd.stat();
  if (!info.isFile() || info.uid !== localUid() || info.nlink !== 1 ||
      (info.mode & 0o077) !== 0 || info.size > MAX_RECORD_BYTES) throw new Error("Unsafe local state file.");
  return info;
}

export async function reserveSigningState(dir = LOCAL_STATE_DIR): Promise<void> {
  await checkParent(dir);
  // Exclusive directory creation is the lock. Never automatically remove it.
  await mkdir(dir, {mode:0o700});
  checkDirectory(await lstat(dir), true);
  await syncDirectory(dirname(dir));
}

async function syncDirectory(dir: string): Promise<void> {
  const fd = await open(dir, constants.O_RDONLY | constants.O_DIRECTORY | constants.O_NOFOLLOW);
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
  const bytes = Buffer.from(JSON.stringify(record,null,2)+"\n","utf8");
  if (bytes.length > MAX_RECORD_BYTES) throw new Error("Signing record exceeds size limit.");
  await checkParent(dir);
  checkDirectory(await lstat(dir), true);
  const fd = await open(join(dir,SIGNED_FILENAME),constants.O_WRONLY | constants.O_CREAT | constants.O_EXCL | constants.O_NOFOLLOW,0o600);
  try { await checkPrivateFile(fd); await fd.writeFile(bytes); await fd.sync(); }
  finally { await fd.close(); }
  await syncDirectory(dir);
}

export async function readSigningRecord(dir = LOCAL_STATE_DIR) {
  await checkParent(dir);
  checkDirectory(await lstat(dir), true);
  return parseSigningRecord(await readPrivateJson(join(dir,SIGNED_FILENAME)));
}

async function readPrivateJson(path: string): Promise<unknown> {
  // Inspect the opened descriptor rather than trusting a separate pathname stat.
  // Nonblocking open prevents a substituted FIFO from hanging reads.
  const fd = await open(path,constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
  try {
    const info = await checkPrivateFile(fd);
    if (info.size === 0) throw new Error("Empty local state file.");
    const bytes = Buffer.alloc(info.size + 1);
    let offset = 0;
    while (offset < bytes.length) {
      const {bytesRead} = await fd.read(bytes,offset,bytes.length-offset,offset);
      if (bytesRead === 0) break;
      offset += bytesRead;
    }
    const after = await checkPrivateFile(fd);
    if (offset !== info.size || after.size !== info.size || after.mtimeMs !== info.mtimeMs || after.ctimeMs !== info.ctimeMs) throw new Error("Local state changed while reading.");
    return JSON.parse(bytes.subarray(0,offset).toString("utf8"));
  } finally { await fd.close(); }
}

/** The unsigned plan is not a signature or approval, but must be read from
 * an owned, bounded, private file in the trusted local checkout. */
export async function readMainnetPlan(path = MAINNET_PLAN_PATH): Promise<unknown> {
  checkDirectory(await lstat(dirname(path)), false);
  return readPrivateJson(path);
}

export async function writeMainnetPlan(plan: unknown, path = MAINNET_PLAN_PATH): Promise<void> {
  checkDirectory(await lstat(dirname(path)), false);
  const bytes = Buffer.from(JSON.stringify(plan,null,2)+"\n","utf8");
  if (bytes.length > MAX_RECORD_BYTES) throw new Error("Plan exceeds size limit.");
  const fd = await open(path, constants.O_WRONLY | constants.O_CREAT | constants.O_EXCL | constants.O_NOFOLLOW, 0o600);
  try { await checkPrivateFile(fd); await fd.writeFile(bytes); await fd.sync(); }
  finally { await fd.close(); }
  await syncDirectory(dirname(path));
}

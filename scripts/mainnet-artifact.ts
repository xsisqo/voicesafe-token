import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import type { InterfaceAbi } from "ethers";

// Exact default-build fingerprints independently pinned in CI.
// These are not the historical Sepolia bytecode fingerprints.
const fingerprints = {
  bytecode: "a0c3935cfa852df29e395990f89f605ea0b2a9ea8f776db0fdb822387e16a57e",
  deployedBytecode: "83bdda7d09546273e66ee5eda55b3db853b32e561f14c5c2784e4f0b5f9e4fd7"
} as const;

export function requirePinnedMainnetArtifact(value: unknown): {
  bytecode: string; deployedBytecode: string; abi: InterfaceAbi;
} {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("Missing VSAFE artifact.");
  const a = value as Record<string, unknown>;
  for (const [field, expected] of Object.entries(fingerprints)) {
    const bytes = a[field];
    if (typeof bytes !== "string" || !/^0x(?:[0-9a-f]{2})+$/.test(bytes) ||
        createHash("sha256").update(bytes).digest("hex") !== expected) {
      throw new Error("Unexpected VSAFE artifact fingerprint: " + field);
    }
  }
  if (!Array.isArray(a.abi)) throw new Error("Missing artifact ABI.");
  return { bytecode: a.bytecode as string, deployedBytecode: a.deployedBytecode as string, abi: a.abi as InterfaceAbi };
}

export async function readPinnedMainnetArtifact() {
  return requirePinnedMainnetArtifact(JSON.parse(await readFile(
    "artifacts/contracts/VoiceSafeToken.sol/VoiceSafeToken.json", "utf8"
  )));
}

import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { describe, it } from "mocha";
import { requirePinnedMainnetArtifact, readPinnedMainnetArtifact } from "../scripts/mainnet-artifact.js";

const artifactPath = "artifacts/contracts/VoiceSafeToken.sol/VoiceSafeToken.json";
const artifact = async () => JSON.parse(await readFile(artifactPath, "utf8"));
const mutate = (hex: string) => hex.slice(0, -2) + (hex.endsWith("00") ? "01" : "00");

describe("Pinned mainnet artifact gate", () => {
  it("accepts the independently pinned clean artifact", async () => {
    const original = await artifact();
    const verified = await readPinnedMainnetArtifact();
    assert.equal(verified.bytecode, original.bytecode);
    assert.equal(verified.deployedBytecode, original.deployedBytecode);
  });
  for (const field of ["bytecode", "deployedBytecode"] as const) {
    it("rejects altered " + field + " including metadata", async () => {
      const original = await artifact();
      assert.throws(() => requirePinnedMainnetArtifact({...original, [field]: mutate(original[field])}), /fingerprint/);
    });
    it("rejects absent or malformed " + field, async () => {
      const original = await artifact();
      for (const bad of [undefined, "0x", "0x0", "0xzz", 123]) {
        assert.throws(() => requirePinnedMainnetArtifact({...original, [field]: bad}), /fingerprint/);
      }
    });
  }
  it("rejects missing or malformed ABI", async () => {
    const original = await artifact();
    assert.throws(() => requirePinnedMainnetArtifact({...original, abi: null}), /ABI/);
  });
  it("rejects invalid artifact containers", () => {
    for (const bad of [null, [], "artifact"]) assert.throws(() => requirePinnedMainnetArtifact(bad));
  });
});
